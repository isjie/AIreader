import { ConfigService } from "../../assets/lib/kookit-extra-browser.min";
import { isElectron } from "react-device-detect";
import localforage from "localforage";
import BookModel from "../../models/Book";
import toast from "react-hot-toast";
import { getStorageLocation, showDownloadProgress } from "../common";
import SyncService from "../storage/syncService";
import { CommonTool } from "../../assets/lib/kookit-extra-browser.min";
import DatabaseService from "../storage/databaseService";
import Book from "../../models/Book";
import i18n from "../../i18n";
import { getCloudConfig } from "./common";
import CoverUtil from "./coverUtil";
import { LocalFileManager } from "./localFile";
import TokenService from "../storage/tokenService";
import { joinPath } from "./folderPath";
declare var window: any;

class BookUtil {
  private static isDownloading = false;
  private static downloadResolvers: Array<() => void> = [];

  static async waitForDownload(): Promise<void> {
    return new Promise((resolve) => {
      BookUtil.downloadResolvers.push(resolve);
    });
  }

  static startNextDownload(): void {
    if (BookUtil.downloadResolvers.length > 0) {
      const next = BookUtil.downloadResolvers.shift();
      if (next) next();
    } else {
      BookUtil.isDownloading = false;
    }
  }

  static async addBook(
    key: string,
    format: string,
    buffer: ArrayBuffer,
    sourcePath?: string
  ) {
    // for both original books and cached boks
    if (ConfigService.getItem("defaultSyncOption")) {
      toast.loading(i18n.t("Uploading book"), {
        id: "add-book",
        position: "bottom-center",
      });
    }
    if (isElectron) {
      const fs = window.electronAPI.fs;
      const path = window.electronAPI.path;
      const dataPath = getStorageLocation() || "";
      try {
        if (!fs.existsSync(path.join(dataPath, "book"))) {
          fs.mkdirSync(path.join(dataPath, "book"), { recursive: true });
        }
        if (
          sourcePath &&
          sourcePath === path.join(dataPath, "book", key + "." + format)
        ) {
          // Source already targets the book library, skip IO entirely.
        } else if (sourcePath && fs.existsSync(sourcePath)) {
          fs.copyFileSync(
            sourcePath,
            path.join(dataPath, "book", key + "." + format)
          );
        } else {
          fs.writeFileSync(
            path.join(dataPath, "book", key + "." + format),
            buffer
          );
        }
        await this.uploadBook(key, format);
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : String(error);
        toast.error(errorMessage);
        throw error;
      }
    } else {
      if (ConfigService.getItem("isUseLocal") === "yes") {
        await LocalFileManager.saveFile(key + "." + format, buffer, "book");
      } else {
        await localforage.setItem(key, buffer);
      }
      await this.uploadBook(key, format);
    }
  }
  static async deleteBook(key: string, format: string) {
    try {
      if (isElectron) {
        const fs = window.electronAPI.fs;
        const path = window.electronAPI.path;
        const dataPath = getStorageLocation() || "";
        await fs.rm(path.join(dataPath, "book", key + "." + format), {
          force: true,
        });
        await this.deleteCloudBook(key, format);
      } else {
        this.deleteCloudBook(key, format);
        if (ConfigService.getItem("isUseLocal") === "yes") {
          return LocalFileManager.deleteFile(key + "." + format, "book");
        } else {
          return localforage.removeItem(key);
        }
      }
    } catch (error) {
      console.error("delete book error:", error);
      throw error;
    }
  }
  static async isBookExist(
    key: string,
    format: string,
    bookPath: string,
    bookSize?: number
  ): Promise<boolean> {
    if (isElectron) {
      const fs = window.electronAPI.fs;
      // 路径拼接用纯函数，文件存在性走异步 file-command（ipcRenderer.invoke）。
      // 旧实现的 path.join + existsSync + statSync 全是 sendSync：书卡整屏
      // 挂载时每张卡都要阻塞渲染线程若干次，正是切「全部图书」卡顿的根因。
      const libraryBookPath = joinPath(
        joinPath(getStorageLocation() || "", "book"),
        key + "." + format
      );
      const statOf = async (target: string) => {
        if (!target) return null;
        try {
          return await fs.promises.stat(target);
        } catch {
          // 目标不存在是常规判定分支，不是异常；其余 IO 错误同样按「不在」处理。
          return null;
        }
      };
      if (key.startsWith("cache")) {
        return (await statOf(libraryBookPath)) !== null;
      }
      if (bookPath && (await statOf(bookPath))) {
        return true;
      }
      const libraryStat = await statOf(libraryBookPath);
      if (!libraryStat) {
        return false;
      }
      // 校验文件大小，不匹配则删除损坏的库内副本。
      if (bookSize !== undefined && bookSize > 0 && libraryStat.size !== bookSize) {
        try {
          await fs.rm(libraryBookPath, { force: true });
        } catch (error) {
          console.warn("[bookUtil] 删除损坏的库内副本失败：", error);
        }
        return false;
      }
      return true;
    }
    if (ConfigService.getItem("isUseLocal") === "yes") {
      return await LocalFileManager.fileExists(key + "." + format, "book");
    }
    return !!(await localforage.getItem(key));
  }
  static fetchBook(
    key: string,
    format: string,
    isArrayBuffer: boolean = false,
    bookPath: string
  ) {
    if (isElectron) {
      return new Promise<File | ArrayBuffer | boolean>((resolve) => {
        var fs = window.electronAPI.fs;
        var path = window.electronAPI.path;
        let _bookPath = path.join(
          getStorageLocation() || "",
          `book`,
          key + "." + format
        );
        var data: any;
        // Read the external source file in place. The library copy is only a
        // fallback for converted formats that have no readable source file.
        if (bookPath && fs.existsSync(bookPath)) {
          data = fs.readFileSync(bookPath);
        } else if (fs.existsSync(_bookPath)) {
          data = fs.readFileSync(_bookPath);
        } else {
          resolve(false);
          return;
        }

        let blobTemp = new Blob([data]);
        let fileTemp = new File([blobTemp], "data", {
          lastModified: new Date().getTime(),
          type: blobTemp.type,
        });
        if (isArrayBuffer) {
          resolve(new Uint8Array(data).buffer);
        } else {
          resolve(fileTemp);
        }
      });
    } else {
      if (ConfigService.getItem("isUseLocal") === "yes") {
        return LocalFileManager.readFile(
          key + "." + format,
          "book"
        ) as Promise<ArrayBuffer>;
      } else {
        return localforage.getItem(key) as Promise<ArrayBuffer>;
      }
    }
  }
  static getBookPath(book: Book) {
    if (isElectron) {
      var fs = window.electronAPI.fs;
      var path = window.electronAPI.path;
      let _bookPath = path.join(
        getStorageLocation() || "",
        `book`,
        book.key + "." + book.format
      );
      if (book.path && fs.existsSync(book.path)) {
        return book.path;
      } else if (fs.existsSync(_bookPath)) {
        return _bookPath;
      } else {
        return "";
      }
    } else {
      return "";
    }
  }
  static fetchAllBooks(Books: BookModel[]) {
    return Books.map((item) => {
      return this.fetchBook(
        item.key,
        item.format.toLowerCase(),
        true,
        item.path
      );
    });
  }
  static async redirectBook(book: BookModel) {
    let toastId = "offline-book-" + book.key;

    // Wait for any ongoing download to complete before starting a new one
    if (BookUtil.isDownloading) {
      toast.loading(i18n.t("Waiting for download..."), {
        id: toastId,
        position: "bottom-center",
      });
      await BookUtil.waitForDownload();
    }

    BookUtil.isDownloading = true;

    if (
      !(await this.isBookExist(
        book.key,
        book.format.toLowerCase(),
        book.path,
        book.size
      )) &&
      !(await this.isBookExist("cache-" + book.key, "zip", book.path))
    ) {
      if (!ConfigService.getItem("defaultSyncOption")) {
        toast(
          i18n.t("Please add data source in the setting-Sync and backup first")
        );
        BookUtil.startNextDownload();
        return;
      }
      toast.loading(i18n.t("Downloading"), {
        id: toastId,
        position: "bottom-center",
      });
      if (
        (await TokenService.getToken("is_authed")) === "yes" &&
        (await this.isBookExistInCloud(book.key))
      ) {
        let timer = showDownloadProgress(
          ConfigService.getItem("defaultSyncOption") || "",
          "cloud",
          book.size,
          toastId
        );
        let result = await this.downloadBook(book.key, book.format);
        clearInterval(timer);
        toast.dismiss(toastId);

        let covers = await CoverUtil.getCloudCoverList();
        for (let cover of covers) {
          if (cover.startsWith(book.key)) {
            await CoverUtil.downloadCover(cover);
          }
        }

        if (result) {
          toast.success(i18n.t("Download successful"), {
            id: toastId,
          });
        } else {
          let result = await this.downloadCacheBook(book.key);
          if (result) {
            toast.success(i18n.t("Download successful"), {
              id: toastId,
            });
          } else {
            toast.error(i18n.t("Download failed"), {
              id: toastId,
            });
            if (ConfigService.getItem("defaultSyncOption") === "adrive") {
              toast.error(
                i18n.t(
                  "Aliyun Drive imposes strict limits on concurrent downloads. It is recommended that you wait 10 seconds before attempting to download again."
                ),
                {
                  id: toastId,
                }
              );
            }
            BookUtil.startNextDownload();
            return;
          }
        }
      } else {
        toast.error(i18n.t("Book not exists"), {
          id: toastId,
        });
        BookUtil.startNextDownload();
        return;
      }
    }

    BookUtil.startNextDownload();

    let ref = book.format.toLowerCase();

    if (isElectron) {
      if (ConfigService.getReaderConfig("isOpenInMain") === "yes") {
        window.electronAPI.invoke("new-tab", {
          url: `${window.location.href.split("#")[0]}#/${ref}/${
            book.key
          }?title=${book.name}&file=${book.key}`,
        });
      } else {
        const ipcRenderer = window.electronAPI;
        ipcRenderer.invoke("open-book", {
          url: `${window.location.href.split("#")[0]}#/${ref}/${
            book.key
          }?title=${book.name}&file=${book.key}`,
          isMergeWord: ConfigService.getReaderConfig("isMergeWord"),
          isAutoFullscreen: ConfigService.getReaderConfig("isAutoFullscreen"),
          isAutoMaximize: ConfigService.getReaderConfig("isAutoMaximize"),
          isPreventSleep: ConfigService.getReaderConfig("isPreventSleep"),
          isAlwaysOnTop: ConfigService.getReaderConfig("isAlwaysOnTop"),
        });
      }
    } else {
      window.open(
        `${window.location.href.split("#")[0]}#/${ref}/${book.key}?title=${
          book.name
        }&file=${book.key}`
      );
    }
  }
  static getBookUrl(book: BookModel) {
    let ref = book.format.toLowerCase();
    return `/${ref}/${book.key}`;
  }
  static reloadBooks(currentBook: BookModel) {
    if (isElectron) {
      if (ConfigService.getReaderConfig("isOpenInMain") === "yes") {
        window.electronAPI.invoke("reload-tab", { bookKey: currentBook.key });
      } else {
        window.electronAPI.invoke("reload-reader", {
          bookKey: currentBook.key,
        });
      }
    } else {
      window.location.reload();
    }
  }
  static async isBookExistInCloud(key: string) {
    let service = ConfigService.getItem("defaultSyncOption");
    if (!service) {
      return false;
    }
    if (isElectron) {
      const ipcRenderer = window.electronAPI;

      let tokenConfig = await getCloudConfig(service);

      return await ipcRenderer.invoke("cloud-exist", {
        ...tokenConfig,
        fileName: key,
        service: service,
        type: "book",
        storagePath: getStorageLocation(),
      });
    } else {
      let syncUtil = await SyncService.getSyncUtil();
      return await syncUtil.isExist(key, "book");
    }
  }
  static async downloadCacheBook(key: string) {
    let service = ConfigService.getItem("defaultSyncOption");
    if (!service) {
      return false;
    }
    if (isElectron) {
      const ipcRenderer = window.electronAPI;

      let tokenConfig = await getCloudConfig(service);

      let result = await ipcRenderer.invoke("cloud-download", {
        ...tokenConfig,
        fileName: "cache-" + key + ".zip",
        service: service,
        type: "book",
        storagePath: getStorageLocation(),
      });
      if (!result) {
        console.error("download cache failed");
        return false;
      }
      return true;
    } else {
      let syncUtil = await SyncService.getSyncUtil();
      let cache = await syncUtil.downloadFile("cache-" + key + ".zip", "book");
      if (!cache) {
        console.error("download cache failed");
        return false;
      }
      await this.addBook("cache-" + key, "zip", cache);
      toast.dismiss("add-book");
      return true;
    }
  }
  static async downloadBook(key: string, format: string) {
    let service = ConfigService.getItem("defaultSyncOption");
    if (!service) {
      return;
    }
    if (isElectron) {
      const ipcRenderer = window.electronAPI;

      let tokenConfig = await getCloudConfig(service);

      let result = await ipcRenderer.invoke("cloud-download", {
        ...tokenConfig,
        fileName: key + "." + format.toLowerCase(),
        service: service,
        type: "book",
        storagePath: getStorageLocation(),
      });
      return result;
    } else {
      let syncUtil = await SyncService.getSyncUtil();
      let bookBuffer = await syncUtil.downloadFile(
        key + "." + format.toLowerCase(),
        "book"
      );
      if (!bookBuffer) {
        return false;
      }
      if (ConfigService.getItem("isUseLocal") === "yes") {
        await LocalFileManager.saveFile(key + "." + format, bookBuffer, "book");
      } else {
        await localforage.setItem(key, bookBuffer);
      }
      toast.dismiss("add-book");
      return true;
    }
  }
  static async uploadBook(key: string, format: string) {
    if (key.startsWith("cache")) {
      return;
    }
    let isAuthed = await TokenService.getToken("is_authed");
    if (isAuthed !== "yes") {
      return;
    }
    let service = ConfigService.getItem("defaultSyncOption");
    if (!service) {
      return;
    }
    if (isElectron) {
      const ipcRenderer = window.electronAPI;

      let tokenConfig = await getCloudConfig(service);
      let result = await ipcRenderer.invoke("cloud-upload", {
        ...tokenConfig,
        fileName: key + "." + format.toLowerCase(),
        service: service,
        type: "book",
        storagePath: getStorageLocation(),
      });
      if (!result) {
        toast.error(i18n.t("Upload failed"), {
          id: "upload-book",
        });
        return;
      }
    } else {
      let syncUtil = await SyncService.getSyncUtil();
      let bookBuffer: any = await this.fetchBook(key, format, true, "");
      let bookBlob = new Blob([bookBuffer], {
        type: CommonTool.getMimeType(format.toLowerCase()),
      });
      let result = await syncUtil.uploadFile(
        key + "." + format.toLowerCase(),
        "book",
        bookBlob
      );
      if (!result) {
        toast.error(i18n.t("Upload failed"), {
          id: "upload-book",
        });
        return;
      }
    }
  }
  static async deleteCloudBook(key: string, format: string) {
    let isAuthed = await TokenService.getToken("is_authed");
    if (isAuthed !== "yes") {
      return;
    }
    let service = ConfigService.getItem("defaultSyncOption");
    if (!service) {
      return;
    }
    if (isElectron) {
      const ipcRenderer = window.electronAPI;

      let tokenConfig = await getCloudConfig(service);

      await ipcRenderer.invoke("cloud-delete", {
        ...tokenConfig,
        fileName: key + "." + format.toLowerCase(),
        service: service,
        type: "book",
        storagePath: getStorageLocation(),
      });
    } else {
      let syncUtil = await SyncService.getSyncUtil();
      await syncUtil.deleteFile(key + "." + format.toLowerCase(), "book");
    }
  }

  static async deleteCacheBook(key: string) {
    await this.deleteBook("cache-" + key, "zip");
  }
  static async offlineBook(key: string, format: string) {
    let result = await this.downloadBook(key, format);
    if (!result) {
      result = await this.downloadCacheBook(key);
    }
    return result;
  }
  static async deleteOfflineBook(key: string) {
    let book: Book = await DatabaseService.getRecord(key, "books");
    if (!book) {
      return;
    }
    await this.deleteBook(key, book.format.toLowerCase());
    await this.deleteCacheBook(key);
    await CoverUtil.deleteOfflineCover(key);
  }
  static async isBookOffline(key: string) {
    let book: Book = await DatabaseService.getRecord(key, "books");
    if (!book) {
      return true;
    }
    return await this.isBookExist(
      key,
      book.format.toLowerCase(),
      book.path,
      book.size
    );
  }
  static async getLocalBookList() {
    let books: Book[] = (await DatabaseService.getAllRecords("books")) || [];
    let fileList: string[] = [];
    for (let book of books) {
      if (
        await this.isBookExist(
          book.key,
          book.format.toLowerCase(),
          "",
          book.size
        )
      ) {
        fileList.push(book.key + "." + book.format.toLowerCase());
      }
      if (await this.isBookExist("cache-" + book.key, "zip", "")) {
        fileList.push("cache-" + book.key + ".zip");
      }
    }
    return fileList;
  }
  static async getCloudBookList() {
    let service = ConfigService.getItem("defaultSyncOption");
    if (!service) {
      return [];
    }
    if (isElectron) {
      const ipcRenderer = window.electronAPI;

      let tokenConfig = await getCloudConfig(service);

      return await ipcRenderer.invoke("cloud-list", {
        ...tokenConfig,
        service: service,
        type: "book",
        storagePath: getStorageLocation(),
      });
    } else {
      let syncUtil = await SyncService.getSyncUtil();
      let cloudBookList = await syncUtil.listFiles("book");
      return cloudBookList;
    }
  }
  static async getBookNamesMapByKeys(bookKeys: string[]) {
    if (bookKeys.length === 0) {
      return {};
    }
    if (isElectron) {
      const ipcRenderer = window.electronAPI;
      let placeholders = bookKeys.map(() => "?").join(",");
      let query = `SELECT key, name FROM books WHERE key IN (${placeholders})`;
      let results = await ipcRenderer.invoke("custom-database-command", {
        query: query,
        data: bookKeys,
        dbName: "books",
        storagePath: getStorageLocation(),
        executeType: "all",
      });
      let map: { [key: string]: string } = {};
      for (let item of results) {
        map[item.key] = item.name;
      }
      return map;
    } else {
      let books: Book[] = (await DatabaseService.getAllRecords("books")) || [];
      let map: { [key: string]: string } = {};
      for (let book of books) {
        if (bookKeys.includes(book.key)) {
          map[book.key] = book.name;
        }
      }
      return map;
    }
  }
  static async getBookKeysWithSort(sortField: string, orderField: string) {
    if (isElectron) {
      const ipcRenderer = window.electronAPI;
      // Get all books first, then sort in JavaScript for natural sorting
      let results = await ipcRenderer.invoke("custom-database-command", {
        query: `SELECT key, ${sortField} FROM books`,
        dbName: "books",
        storagePath: getStorageLocation(),
        executeType: "all",
      });

      if (sortField === "name" || sortField === "author") {
        results.sort((a: any, b: any) => {
          const comparison = a[sortField].localeCompare(
            b[sortField],
            undefined,
            { numeric: true, sensitivity: "base" }
          );
          return orderField === "ASC" ? comparison : -comparison;
        });
      } else if (sortField === "key") {
        if (orderField === "DESC") {
          results = results.reverse();
        }
      } else {
        results.sort((a: any, b: any) => {
          const comparison = (a[sortField] || 0) - (b[sortField] || 0);
          return orderField === "ASC" ? comparison : -comparison;
        });
      }

      return results.map((item: any) => ({ key: item.key }));
    } else {
      let books: Book[] = (await DatabaseService.getAllRecords("books")) || [];
      if (sortField === "name") {
        books.sort((a, b) => {
          const comparison = a.name.localeCompare(b.name, undefined, {
            numeric: true,
            sensitivity: "base",
          });
          return orderField === "ASC" ? comparison : -comparison;
        });
        return books.map((item) => {
          return { key: item.key };
        });
      } else if (sortField === "author") {
        books.sort((a, b) => {
          const comparison = a.author.localeCompare(b.author, undefined, {
            numeric: true,
            sensitivity: "base",
          });
          return orderField === "ASC" ? comparison : -comparison;
        });
        return books.map((item) => {
          return { key: item.key };
        });
      } else if (sortField === "key") {
        if (orderField === "DESC") {
          books = books.reverse();
        }
        return books.map((item) => {
          return { key: item.key };
        });
      } else {
        books.sort((a, b) => {
          const comparison =
            ((a as any)[sortField] || 0) - ((b as any)[sortField] || 0);
          return orderField === "ASC" ? comparison : -comparison;
        });
        return books.map((item) => {
          return { key: item.key };
        });
      }
    }
  }
  /**
   * 按外部原文件路径查找已入库的书。
   *
   * 路径是书籍的唯一身份：内容相同的另一份文件（不同路径）不会命中，
   * 因此「文件可以重复」在这里得到保证；只有同一个文件被重复登记时才
   * 命中，用于避免库内出现指向同一磁盘文件的两条记录。
   * 路径比较与同步规则层一致，统一走 resolve 归一化。
   */
  static async getBookByPath(filePath: string): Promise<Book | null> {
    if (!filePath) return null;
    const pathApi = isElectron ? window.electronAPI.path : null;
    const target = pathApi ? pathApi.resolve(filePath) : filePath;
    const books: Book[] = (await DatabaseService.getAllRecords("books")) || [];
    return (
      books.find((book) => {
        if (!book.path) return false;
        const candidate = pathApi ? pathApi.resolve(book.path) : book.path;
        return candidate === target;
      }) || null
    );
  }
  /**
   * 按 PDF 内容指纹查书，仅用于迁移旧版 pdf.js 的阅读位置记录。
   * 这是历史数据的关联键，不参与书籍身份判定或去重。
   */
  static async getPDFBookByMd5(md5: string) {
    if (!md5) {
      return null;
    }
    if (isElectron) {
      const ipcRenderer = window.electronAPI;
      return await ipcRenderer.invoke("custom-database-command", {
        query: `SELECT * FROM books WHERE md5 LIKE ? LIMIT 1`,
        data: [`%${md5}%`],
        dbName: "books",
        storagePath: getStorageLocation(),
        executeType: "get",
      });
    } else {
      let books: Book[] = (await DatabaseService.getAllRecords("books")) || [];
      for (let book of books) {
        if (book.md5 && book.md5.includes(md5)) {
          return book;
        }
      }
      return null;
    }
  }
  static async searchBooksByKeyword(keyword: string) {
    if (isElectron) {
      const ipcRenderer = window.electronAPI;
      return await ipcRenderer.invoke("custom-database-command", {
        query: `SELECT * FROM books WHERE name LIKE ? OR author LIKE ? OR key LIKE ?`,
        data: [`%${keyword}%`, `%${keyword}%`, `%${keyword}%`],
        dbName: "books",
        storagePath: getStorageLocation(),
        executeType: "all",
      });
    } else {
      let books: Book[] = (await DatabaseService.getAllRecords("books")) || [];
      let results: Book[] = [];
      const lowerKeyword = keyword.toLowerCase();
      for (let book of books) {
        if (
          book.name?.toLowerCase().includes(lowerKeyword) ||
          book.author?.toLowerCase().includes(lowerKeyword) ||
          book.key?.toLowerCase().includes(lowerKeyword)
        ) {
          results.push(book);
        }
      }
      return results;
    }
  }
  static async getBookList() {
    if (isElectron) {
      const ipcRenderer = window.electronAPI;
      return await ipcRenderer.invoke("custom-database-command", {
        query: `SELECT key, format, md5, path FROM books`,
        dbName: "books",
        storagePath: getStorageLocation(),
        executeType: "all",
      });
    } else {
      let books: Book[] = (await DatabaseService.getAllRecords("books")) || [];
      return books;
    }
  }
}

export default BookUtil;
