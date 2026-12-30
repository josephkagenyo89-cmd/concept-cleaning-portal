import { LoaderCircle } from "lucide-react";

type ErpLoadingScreenProps = {
  fullScreen?: boolean;
  label?: string;
};

export default function ErpLoadingScreen({
  fullScreen = false,
  label = "Welcome to Concept Cleaning Services",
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
        <div className="erp-loading-screen__brand" aria-hidden="true">
          <img
            src="/icon-512.png"
            alt=""
            className="erp-loading-screen__logo"
          />
          <span className="erp-loading-screen__brand-glow" />
        </div>
        <span className="erp-loading-screen__welcome">Welcome to</span>
        <strong className="erp-loading-screen__title">Concept Cleaning Services</strong>
        <span className="erp-loading-screen__label">{label === "Welcome to Concept Cleaning Services" ? "Preparing your workspace" : label}</span>
        <div className="erp-loading-screen__track" aria-hidden="true">
          <span />
        </div>
        <LoaderCircle className="erp-loading-screen__spinner" aria-hidden="true" />
      </div>
    </div>
  );
}
