import { LoaderCircle } from "lucide-react";

type ErpLoadingScreenProps = {
  fullScreen?: boolean;
  label?: string;
};

export default function ErpLoadingScreen({
  fullScreen = false,
  label = "Loading your workspace",
}: ErpLoadingScreenProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className={fullScreen
        ? "erp-loading-screen erp-loading-screen--full"
        : "erp-loading-screen"}
    >
      <div className="erp-loading-screen__content">
        <div className="erp-loading-screen__mark" aria-hidden="true">
          <LoaderCircle className="erp-loading-screen__spinner" />
        </div>
        <span className="erp-loading-screen__label">{label}</span>
        <div className="erp-loading-screen__track" aria-hidden="true">
          <span />
        </div>
      </div>
    </div>
  );
}
