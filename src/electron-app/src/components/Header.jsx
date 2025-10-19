import React from 'react';
import './Header.css';
import healthnzLogo from '../assets/healthnz_logo.png';

/**
 * Application header with Health NZ branding and title.
 */
const Header = () => {
  return (
    <header className="app-header">
      <div className="header-left">
        {/* Health New Zealand logo */}
        <img src={healthnzLogo} alt="Health New Zealand Logo" className="logo" />
      </div>
      <div className="header-right">
        {/* Application title */}
        <h1>Referral PDF Processor</h1>
      </div>
    </header>
  );
};

export default Header;