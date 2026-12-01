import React from "react";
import "./footer.css";

// AIreader is distributed as a local desktop app; there is no hosted web
// site, so the site-specific ICP footer is never rendered.
const isCNSite = false;

const Footer = () => {
  if (!isCNSite) return null;

  return (
    <div className="footer-bar">
      <div className="footer-links">
        <a
          className="footer-link"
          href="https://beian.miit.gov.cn/"
          target="_blank"
          rel="noopener noreferrer"
        >
          赣ICP备2025064160号-1
        </a>
        <a
          className="footer-link"
          href="https://beian.mps.gov.cn/#/query/webSearch?code=36082902000244"
          target="_blank"
          rel="noopener noreferrer"
        >
          赣公网安备36082902000244号
        </a>
      </div>
    </div>
  );
};

export default Footer;
