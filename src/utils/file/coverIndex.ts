/**
 * 封面目录索引：书卡展示所需的磁盘封面路径，统一在这里一次预计算。
 *
 * 为什么需要这一层
 * ----------------
 * preload 暴露的 electronAPI.fs / electronAPI.path 每个方法都是
 * ipcRenderer.sendSync —— 调用期间渲染进程的整条 JS 线程被阻塞。原实现里
 * 每张书卡挂载时各自执行 path.join + existsSync + readdirSync(整个封面目录)，
 * 28 张卡一次「切到全部图书」就产生约 280 次同步往返；CPU profile 实测
 * sendSync 自身 134ms，外加两段 89/66ms 的长任务，这正是切换卡顿的根因。
 *
 * 与 v82 的 folderPath / bookPathIndex 同一架构：磁盘枚举只做一次、且走
 * 异步 file-command（不阻塞渲染线程），结果存成内存索引，视图层只做零 IO
 * 的字符串查表。封面写入/删除后由调用方 invalidate，下次 ensure 重新扫描。
 */
import { isElectron } from "react-device-detect";
import { getStorageLocation } from "../common";
import { joinPath } from "./folderPath";

declare var window: any;

/** 封面文件统一命名为 `${bookKey}.${ext}`，按文件名还原所属书籍 key。 */
const coverKeyOf = (fileName: string): string => {
  const dot = fileName.lastIndexOf(".");
  return dot > 0 ? fileName.slice(0, dot) : fileName;
};

class CoverIndex {
  /** key → 封面文件绝对路径。null 表示尚未建立或已失效。 */
  private byKey: Map<string, string> | null = null;
  /** 并发去重：整屏书卡同时挂载只发一次 IO。 */
  private pending: Promise<void> | null = null;

  private get directory(): string {
    return joinPath(getStorageLocation() || "", "cover");
  }

  /**
   * 异步预热索引；重复调用共享同一次 IO。
   * 封面目录不存在是新书库的正常状态，返回空索引；其它 IO 错误明确告警
   * 后同样降级为空索引，书卡回退到内嵌封面，不让整个书库视图崩掉。
   */
  async ensure(): Promise<void> {
    if (this.byKey) return;
    if (this.pending) return this.pending;
    if (!isElectron) {
      this.byKey = new Map();
      return;
    }
    this.pending = (async () => {
      let directory = "";
      let files: string[] = [];
      try {
        directory = this.directory;
        files = (await window.electronAPI.fs.promises.readdir(directory)) || [];
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (!/ENOENT/.test(message)) {
          console.warn("[coverIndex] 无法读取封面目录，降级为空索引：", error);
        }
        this.byKey = new Map();
        return;
      }
      const index = new Map<string, string>();
      for (const file of files) {
        if (typeof file !== "string") continue;
        const key = coverKeyOf(file);
        // 同 key 多格式时保留第一个，与旧 readdirSync + imageFiles[0] 一致。
        if (!index.has(key)) {
          index.set(key, joinPath(directory, file));
        }
      }
      this.byKey = index;
    })().finally(() => {
      this.pending = null;
    });
    return this.pending;
  }

  /** 纯内存查表，零 IPC。索引未建立时返回空串（调用方回退 book.cover）。 */
  lookup(key: string): string {
    if (!key || !this.byKey) return "";
    return this.byKey.get(key) || "";
  }

  /** 封面写入/删除后调用，下次 ensure 会重新扫描。 */
  invalidate(): void {
    this.byKey = null;
  }
}

export const coverIndex = new CoverIndex();
