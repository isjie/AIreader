import React from "react";

export type SwitchRowVariant = "dialog" | "setting" | "panel";

export interface SwitchRowProps {
  title: React.ReactNode;
  isEnabled: boolean;
  onClick: () => void;
  variant?: SwitchRowVariant;
  style?: React.CSSProperties;
  titleStyle?: React.CSSProperties;
}

const SwitchRow = ({
  title,
  isEnabled,
  onClick,
  variant = "dialog",
  style,
  titleStyle,
}: SwitchRowProps) => {
  const isDialog = variant === "dialog";

  // A native button gives the switch keyboard activation, focus visibility and
  // an accessible checked state without duplicating click handling here.
  const switchNode = (
    <button
      type="button"
      role="switch"
      aria-checked={isEnabled}
      aria-label={typeof title === "string" ? title : undefined}
      className="ui-switch"
      onClick={(event) => {
        if (isDialog) event.stopPropagation();
        onClick();
      }}
    />
  );

  if (isDialog) {
    return (
      <div className="scale-page-fit-switch" style={style} onClick={onClick}>
        <span className="scale-page-fit-switch-title" style={titleStyle}>
          {title}
        </span>
        {switchNode}
      </div>
    );
  }

  if (variant === "panel") {
    return (
      <div className="single-control-switch-container" style={style}>
        <span className="single-control-switch-title" style={titleStyle}>
          {title}
        </span>
        {switchNode}
      </div>
    );
  }

  return (
    <div className="setting-dialog-new-title" style={style}>
      <span style={{ width: "calc(100% - 100px)", ...titleStyle }}>
        {title}
      </span>
      {switchNode}
    </div>
  );
};

export default SwitchRow;
