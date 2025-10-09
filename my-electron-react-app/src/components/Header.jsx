import React from 'react';
import './Header.css';
import healthnzLogo from '../assets/healthnz_logo.png';

const Header = () => {
  return (
    <header className="app-header">
      <div className="header-content">
        <div className="header-logo">
          <img src={healthnzLogo} alt="Health New Zealand Logo" className="logo" />
        </div>
        <div className="header-text">
          <h1>Referral PDF Processor</h1>
        </div>
      </div>
    </header>
  );
};

export default Header;