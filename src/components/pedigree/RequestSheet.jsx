import { createPortal } from "react-dom";
import { SHEET_TEXT } from "./sheetText";

const Rows = ({ title, rows }) => (
  <>
    <h2>{title}</h2>
    <table>
      <tbody>
        {rows.map(([label, value]) => (
          <tr key={label}>
            <th>{label}</th>
            <td>{value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </>
);

// Só sai no papel: resumo do pedido para levar ao órgão. Não é pedigree nem certificado.
const RequestSheet = ({ entity, situation, groups, price }) =>
  createPortal(
    <div className="request-sheet hidden print:block" data-testid="ficha-impressa">
      <p className="brand">{SHEET_TEXT.brand}</p>
      <h1>{situation}</h1>
      <p className="warning">{SHEET_TEXT.warning}</p>
      <p>
        <strong>{SHEET_TEXT.entity}</strong> {entity.name}
      </p>
      {groups.map(([title, rows]) => (
        <Rows key={title} title={title} rows={rows} />
      ))}
      {price.rows.length > 0 && <Rows title={SHEET_TEXT.price} rows={price.rows} />}
      <p className="sign">{SHEET_TEXT.signer}</p>
      <p className="sign">{SHEET_TEXT.signature}</p>
      <p className="foot">
        {SHEET_TEXT.foot} {entity.site[1]}
      </p>
      <style>{`
        @media print {
          @page { margin: 14mm; }
          html, body { background: #fff !important; min-height: 0 !important; }
          body > *:not(.request-sheet) { display: none !important; }
          .request-sheet { color: #0f172a; font-size: 10pt; }
          .request-sheet .brand { color: #0b5d3b; font-weight: 800; font-size: 9pt; text-transform: uppercase; }
          .request-sheet h1 { font-size: 17pt; font-weight: 800; margin: 1mm 0 2mm; }
          .request-sheet h2 { font-size: 11pt; font-weight: 800; margin: 3mm 0 1mm; }
          .request-sheet .warning { border: 0.4mm solid #b45309; padding: 2mm 3mm; margin-bottom: 3mm; font-weight: 700; }
          .request-sheet table { width: 100%; border-collapse: collapse; }
          .request-sheet th, .request-sheet td { border: 0.2mm solid #94a3b8; padding: 1.1mm 2mm; text-align: left; vertical-align: top; }
          .request-sheet th { width: 38%; font-weight: 700; }
          .request-sheet .sign { border-bottom: 0.3mm solid #0f172a; margin-top: 8mm; padding-bottom: 1mm; }
          .request-sheet .foot { margin-top: 3mm; font-size: 8pt; }
        }
      `}</style>
    </div>,
    document.body,
  );

export default RequestSheet;
