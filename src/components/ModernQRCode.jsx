import React, { useMemo } from 'react';
import QRCodeModel from 'qr.js/lib/QRCode';
import ErrorCorrectLevel from 'qr.js/lib/ErrorCorrectLevel';

/**
 * ModernQRCode
 * Renders a crisp black-and-white QR code with classic square modules,
 * a clean grid-aligned center cutout, and the VisiTrack logo centered inside.
 */
export default function ModernQRCode({
  id = 'QRCode_SVG',
  value,
  size = 240,
  level = 'M',
  bgColor = '#ffffff',
  fgColor = '#000000',
  logoSrc = '/visitrak-badge.png',
  logoAlt = 'VisiTrack Logo',
  logoScale = 0.2,
  quietZone = 3,
  isDisabled = false,
  style,
  className = '',
}) {
  const {
    moduleCount,
    viewBoxSize,
    modulesPath,
    logoSizePct,
  } = useMemo(() => {
    const safeValue = value || ' ';
    const ecLevel = ErrorCorrectLevel[level] ?? ErrorCorrectLevel.M;
    const qr = new QRCodeModel(-1, ecLevel);
    qr.addData(safeValue);
    qr.make();

    const modules = qr.modules;
    const count = modules.length;
    const vbSize = count + quietZone * 2;
    const center = count / 2;

    // Grid-aligned square cutout in the center for the VisiTrack logo
    const halfHole = Math.ceil((count * logoScale) / 2) + 1;
    const minCut = Math.floor(center) - halfHole;
    const maxCut = Math.ceil(center) + halfHole;

    const parts = [];
    for (let r = 0; r < count; r += 1) {
      for (let c = 0; c < count; c += 1) {
        if (!modules[r][c]) continue;
        if (logoSrc && r >= minCut && r < maxCut && c >= minCut && c < maxCut) {
          continue;
        }
        parts.push(`M ${c + quietZone} ${r + quietZone} h 1 v 1 h -1 Z`);
      }
    }

    const logoPct = ((count * logoScale) / vbSize) * 100;

    return {
      moduleCount: count,
      viewBoxSize: vbSize,
      modulesPath: parts.join(' '),
      logoSizePct: logoPct,
    };
  }, [value, level, quietZone, logoSrc, logoScale]);

  return (
    <div
      className={`modern-qr-wrapper ${className}`.trim()}
      style={{
        position: 'relative',
        width: size,
        maxWidth: '100%',
        aspectRatio: '1 / 1',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        ...style,
      }}
    >
      <svg
        id={id}
        width={size}
        height={size}
        viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
        xmlns="http://www.w3.org/2000/svg"
        shapeRendering="crispEdges"
        role="img"
        aria-label={`Visitor QR Code (${moduleCount}x${moduleCount})`}
        style={{ display: 'block', width: '100%', height: '100%' }}
      >
        <rect x="0" y="0" width={viewBoxSize} height={viewBoxSize} fill={bgColor} />
        <path d={modulesPath} fill={isDisabled ? '#d4d4d4' : fgColor} />
      </svg>

      {logoSrc && (
        <img
          src={logoSrc}
          alt={logoAlt}
          className="modern-qr-logo"
          style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: `${logoSizePct}%`,
            height: `${logoSizePct}%`,
            objectFit: 'contain',
            display: 'block',
            pointerEvents: 'none',
          }}
        />
      )}
    </div>
  );
}
