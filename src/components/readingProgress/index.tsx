import { useTranslation } from "react-i18next";
import { formatProgressLabel } from "./progressLabel";

interface ReadingProgressProps {
  percentage?: string;
}

/**
 * Shared reading-progress label used by every book item variant.
 * All formatting rules live in the pure `formatProgressLabel` helper; this
 * component only maps the result to translated text and JSX, so there is
 * exactly one place where the "percent / Done" behaviour is defined.
 */
const ReadingProgress = ({ percentage }: ReadingProgressProps) => {
  const { t } = useTranslation();
  const label = formatProgressLabel(percentage);

  if (label.kind === "done") return <>{t("Done")}</>;
  return (
    <>
      {label.value}
      <span>%</span>
    </>
  );
};

export default ReadingProgress;
