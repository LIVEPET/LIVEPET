// O Atlas, guia do LivePet, desenhado em SVG. É enfeite: leitores de tela pulam.
// humor: normal | feliz | procurando | duvida | aviso | calmo
// corte: "inteiro" (com anel e sombra) ou "cabeca" (para o botão)

const OLHOS = {
  normal: (
    <g className="a-olhos">
      <rect x="73" y="88" width="15" height="24" rx="7.5" />
      <rect x="112" y="88" width="15" height="24" rx="7.5" />
      <circle className="a-brilho" cx="83.5" cy="94" r="2.8" />
      <circle className="a-brilho" cx="122.5" cy="94" r="2.8" />
    </g>
  ),
  feliz: (
    <g className="a-olhos a-traco-luz">
      <path d="M72 106Q80.5 89 89 106" />
      <path d="M111 106Q119.5 89 128 106" />
    </g>
  ),
  procurando: (
    <g className="a-olhos a-procura">
      <rect x="66" y="92" width="13" height="18" rx="6.5" />
      <rect x="101" y="92" width="13" height="18" rx="6.5" />
      <circle className="a-brilho" cx="70" cy="97" r="2.4" />
      <circle className="a-brilho" cx="105" cy="97" r="2.4" />
    </g>
  ),
  duvida: (
    <g className="a-olhos">
      <rect x="73" y="90" width="15" height="22" rx="7.5" />
      <rect x="112" y="96" width="15" height="14" rx="7" />
      <circle className="a-brilho" cx="83.5" cy="96" r="2.6" />
      <path className="a-sobrancelha" d="M110 88L128 85" />
    </g>
  ),
  aviso: (
    <g className="a-olhos">
      <circle cx="80.5" cy="100" r="10.5" />
      <circle cx="119.5" cy="100" r="10.5" />
      <circle className="a-brilho" cx="84.5" cy="95" r="3.6" />
      <circle className="a-brilho" cx="123.5" cy="95" r="3.6" />
    </g>
  ),
  calmo: (
    <>
      <g className="a-olhos a-traco-luz">
        <path d="M72 97Q80.5 109 89 97" />
        <path d="M111 97Q119.5 109 128 97" />
      </g>
      <path
        className="a-visor-coracao"
        d="M100 120c-4-3-6.5-5-6.5-7.3 0-1.8 1.4-3.2 3.2-3.2 1.3 0 2.4.7 3.3 1.9.9-1.2 2-1.9 3.3-1.9 1.8 0 3.2 1.4 3.2 3.2 0 2.3-2.5 4.3-6.5 7.3Z"
      />
    </>
  ),
};

const AtlasDesenho = ({ humor = "normal", corte = "inteiro", className = "" }) => {
  const cabeca = corte === "cabeca";
  return (
    <svg
      className={`atl-desenho ${className}`}
      data-humor={humor}
      viewBox={cabeca ? "6 4 188 166" : "0 0 200 220"}
      aria-hidden="true"
      focusable="false"
    >
      {!cabeca && <ellipse className="a-sombra" cx="100" cy="207" rx="44" ry="6.5" />}
      <g className="a-corpo">
        {!cabeca && <path className="a-anel a-anel-tras" transform="rotate(-8 100 160)" d="M16 160A84 17 0 0 1 184 160" />}
        <path className="a-traco" d="M117 64L146 19C149 14 157 15 157.5 22L163 78Z" />
        <path className="a-orelha-dentro" d="M129 58L146 33L151 66Z" />
        <path className="a-fio" d="M100 54C100 44 104 38 102 30" />
        <path
          className="a-coracao"
          d="M102 31C92 23 91 13 97.5 12.5C100 12.3 101.5 14 102 16C102.5 14 104 12.3 106.5 12.5C113 13 112 23 102 31Z"
        />
        <rect className="a-traco" x="38" y="52" width="124" height="100" rx="46" />
        <path
          className="a-orelha"
          d="M56 58C41 49 22 55 18 78C14 98 18 116 30 124C40 130 48 121 47 108C46 94 49 79 58 67Z"
        />
        <rect className="a-visor" x="54" y="76" width="92" height="48" rx="24" />
        <path className="a-reflexo" d="M66 84Q74 80 84 80" />
        {OLHOS[humor] || OLHOS.normal}
        <path className="a-nariz" d="M95 129H105L100 135Z" />
        <path className="a-fio a-fino" d="M92 138Q96 143 100 138Q104 143 108 138" />
        <ellipse className="a-bochecha" cx="63" cy="135" rx="7" ry="4.5" />
        <ellipse className="a-bochecha" cx="137" cy="135" rx="7" ry="4.5" />
        <rect className="a-coleira" x="64" y="146" width="72" height="13" rx="6.5" />
        <circle className="a-joia" cx="100" cy="152.5" r="8.5" />
        <path
          className="a-estrela"
          d="M100 146.8L101.6 151 105.8 152.5 101.6 154 100 158.2 98.4 154 94.2 152.5 98.4 151Z"
        />
        {!cabeca && (
          <>
            <path className="a-anel" transform="rotate(-8 100 160)" d="M16 160A84 17 0 0 0 184 160" />
            <path className="a-anel-luz" transform="rotate(-8 100 160)" d="M16 160A84 17 0 0 0 184 160" />
          </>
        )}
      </g>
    </svg>
  );
};

export default AtlasDesenho;
