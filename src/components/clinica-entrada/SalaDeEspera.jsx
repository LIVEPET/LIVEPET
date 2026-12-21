/**
 * Desenho da sala de espera: o cão e o gato da logo diante da porta da conferência.
 * `situacao`: "aguardando" (lupa no vidro), "recusada" (bilhete na porta) ou "aprovada" (porta aberta).
 * É enfeite: o que aconteceu está sempre escrito no texto da tela.
 */
const SalaDeEspera = ({ situacao = "aguardando" }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 210" className="sala" data-situacao={situacao} aria-hidden="true" focusable="false">
    <defs><clipPath id="sl-vidro"><circle cx="298" cy="84" r="21" /></clipPath></defs>

    {/* parede, tapete e chão */}
    <ellipse cx="172" cy="108" rx="150" ry="86" fill="var(--ps)" />
    <ellipse cx="146" cy="191" rx="112" ry="9" fill="var(--pg)" opacity=".22" />
    <path d="M4 191H350" stroke="var(--p)" strokeWidth="3" strokeLinecap="round" />

    {/* vaso */}
    <g transform="translate(-14 0)">
      <g fill="none" stroke="var(--pg)" strokeWidth="4" strokeLinecap="round">
        <path d="M36 164C36 146 34 136 28 126M36 158C40 146 46 140 52 136M36 160C30 150 24 146 18 145" />
      </g>
      <path d="M24 164H48L45 189H27Z" fill="var(--co)" />
    </g>

    {/* sala do outro lado: só aparece quando a porta abre */}
    <g className="dentro">
      <path d="M262 190V70A36 36 0 0 1 334 70V190Z" fill="var(--am)" opacity=".45" />
      <path d="M262 190L196 206H300L334 190Z" fill="var(--am)" opacity=".35" />
      <path d="M292 130c-12-9-18-15-18-23 0-6 4-10 9-10 4 0 7 2 9 6 2-4 5-6 9-6 5 0 9 4 9 10 0 8-6 14-18 23Z" fill="var(--co)" />
    </g>
    <path d="M258 191V70A40 40 0 0 1 338 70V191" fill="none" stroke="var(--tr)" strokeWidth="4" strokeLinejoin="round" />

    {/* porta da conferência */}
    <g className="porta">
      <path d="M262 189V70A36 36 0 0 1 334 70V189Z" fill="var(--p)" />
      <circle cx="298" cy="84" r="24" fill="var(--pg)" />
      <circle cx="298" cy="84" r="21" fill="#FFF3D1" />
      <g clipPath="url(#sl-vidro)">
        <rect x="284" y="70" width="28" height="36" rx="3" fill="#fff" stroke="var(--pg)" strokeWidth="2" />
        <path d="M289 78H307M289 85H303M289 92H307" stroke="var(--pg)" strokeWidth="2.5" strokeLinecap="round" opacity=".55" />
        <g className="lupa">
          <path d="M304 92L313 101" stroke="var(--tr)" strokeWidth="4" strokeLinecap="round" />
          <circle cx="298" cy="86" r="8.5" fill="var(--am)" fillOpacity=".4" stroke="var(--tr)" strokeWidth="3" />
        </g>
      </g>
      <circle cx="270" cy="136" r="4" fill="var(--am)" />
      {/* patinha na porta */}
      <g fill="#fff" opacity=".92">
        <path d="M298 144c7 0 13 7 13 12 0 5-4 6-7 6-2 0-4-1-6-1s-4 1-6 1c-3 0-7-1-7-6 0-5 6-12 13-12Z" />
        <circle cx="284" cy="144" r="4" />
        <circle cx="293" cy="137" r="4.3" />
        <circle cx="303" cy="137" r="4.3" />
        <circle cx="312" cy="144" r="4" />
      </g>
    </g>

    {/* bilhete: só na situação "precisa de ajuste" */}
    <g className="folha">
      <rect x="276" y="108" width="44" height="54" rx="4" fill="#fff" stroke="var(--tr)" strokeWidth="3" />
      <path d="M284 122H312M284 131H306" stroke="var(--pg)" strokeWidth="3" strokeLinecap="round" opacity=".5" />
      <path d="M285 150l18-14 6 7-18 14-8 1Z" fill="var(--am)" stroke="var(--tr)" strokeWidth="2.4" strokeLinejoin="round" />
      <circle cx="298" cy="108" r="5" fill="var(--co)" stroke="var(--tr)" strokeWidth="2.4" />
    </g>

    {/* o coração da logo, batendo */}
    <path className="coracao" d="M184 62c-13-9-19-16-19-24 0-7 5-11 10-11 4 0 7 2 9 6 2-4 5-6 9-6 5 0 10 4 10 11 0 8-6 15-19 24Z" fill="var(--co)" />

    {/* cachorro da logo, virado para a porta */}
    <g transform="translate(222 33.4) scale(-.36 .36)">
      <g className="rabo-cao">
        <path className="fio" d="M430 412C480 415 515 380 512 330" style={{ strokeWidth: 26 }} />
        <path d="M430 412C480 415 515 380 512 330" fill="none" stroke="#fff" strokeWidth="10" strokeLinecap="round" />
      </g>
      <path className="traco" d="M165 140C185 120 198 105 203 75C212 40 245 25 285 27C330 30 362 55 368 100C412 165 452 250 452 335C452 400 420 435 365 435H238C222 435 222 410 240 406L262 402C258 380 258 360 262 335C268 295 281 262 278 222C278 188 252 172 215 176C185 180 166 166 165 140Z" />
      <path className="fio" d="M262 402H300M330 330C300 350 292 390 310 432" />
      <path d="M284 216C326 214 372 192 398 152" fill="none" stroke="var(--co)" strokeWidth="14" strokeLinecap="round" />
      <g className="orelha"><path className="traco" d="M277 68C280 110 300 142 330 140C360 138 374 115 366 88" /></g>
      <circle className="olho olhos" cx="227" cy="87" r="9" />
      <path d="M165 138c-4-10 6-18 18-16l-10 20Z" className="olho" />
    </g>

    {/* gato da logo */}
    <g transform="translate(186 34.5) scale(.36)">
      <g className="rabo-gato">
        <path className="fio" d="M50 414C-10 425 -62 400 -52 345" style={{ strokeWidth: 24 }} />
        <path d="M50 414C-10 425 -62 400 -52 345" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" />
      </g>
      <path className="traco" d="M15 155C17 180 22 190 35 202C50 240 10 290 10 345C10 400 45 432 90 432C140 432 160 395 155 345C150 290 118 255 125 215C128 195 146 190 135 150C122 152 115 156 105 156C80 148 60 148 45 158C35 160 25 158 15 155Z" />
      <circle className="olho olhos g" cx="92" cy="172" r="8" />
      <path className="fio" d="M96 430C88 400 92 372 104 350" />
      <path d="M42 214C68 226 98 226 122 214" fill="none" stroke="var(--am)" strokeWidth="13" strokeLinecap="round" />
    </g>
  </svg>
);

export default SalaDeEspera;
