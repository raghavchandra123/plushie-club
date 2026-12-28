import qrcode from '../vendor/qrcode.js';

// Where a phone joins the club with this code, as a link and as something to scan.
export function invite(code) {
  const link = `${new URL('play', document.baseURI)}#${code}`;
  const qr = qrcode(0, 'M');
  qr.addData(link);
  qr.make();
  return { code, link, qr: qr.createSvgTag({ margin: 0, scalable: true }) };
}
