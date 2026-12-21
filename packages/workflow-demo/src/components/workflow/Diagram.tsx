/**
 * The architecture diagram from the design prototype (workflow.html): the
 * licensed editor in your app, the definition in your database, the MIT
 * runtime in your backend, and no KraftWizard servers. A wide drawing, and a
 * tall one below 760px.
 */
export function Diagram() {
  return (
    <figure className="ws-diagram site-reveal" aria-labelledby="diagramCaption">
      <figcaption id="diagramCaption" className="kw-sr-only">
        Architecture: the licensed editor runs in your app and saves a JSON definition to your
        database; the MIT runtime in your backend loads it and runs the steps against your Postgres
        and third-party APIs. No KraftWizard servers are involved.
      </figcaption>
      <svg className="ws-wide" viewBox="0 0 1040 400" role="img" aria-hidden="true">
        <defs>
          <marker
            id="arw"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="8"
            markerHeight="8"
            orient="auto-start-reverse"
          >
            <path d="M0 0 10 5 0 10z" fill="var(--kw-flow)" />
          </marker>
          <marker
            id="arwSoft"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M0 0 10 5 0 10z" fill="var(--kw-border-strong)" />
          </marker>
        </defs>
        <rect className="d-box" x="20" y="30" width="300" height="300" rx="18" />
        <text className="d-title" x="44" y="66">
          Your app
        </text>
        <text className="d-sub" x="44" y="86">
          in your users’ browser
        </text>
        <rect className="d-paid" x="40" y="108" width="260" height="66" rx="12" />
        <text className="d-mono" x="58" y="136">
          workflow-builder
        </text>
        <text className="d-small" x="58" y="156">
          the visual editor
        </text>
        <rect className="d-tag-paid" x="222" y="122" width="62" height="20" rx="10" />
        <text className="d-tag-paid-t" x="253" y="136" textAnchor="middle">
          PAID
        </text>
        <rect className="d-node" x="50" y="204" width="76" height="30" rx="8" />
        <text className="d-small" x="88" y="224" textAnchor="middle">
          Trigger
        </text>
        <rect className="d-node" x="148" y="204" width="76" height="30" rx="8" />
        <text className="d-small" x="186" y="224" textAnchor="middle">
          If / else
        </text>
        <rect className="d-node" x="246" y="204" width="56" height="30" rx="8" />
        <text className="d-small" x="274" y="224" textAnchor="middle">
          Slack
        </text>
        <path className="d-arrow-soft" d="M126 219h18M224 219h18" markerEnd="url(#arwSoft)" />
        <text className="d-sub" x="44" y="272">
          Users design and test automations
        </text>
        <text className="d-label" x="44" y="306">
          onSave(definition)
        </text>
        <path className="d-arrow d-flow" d="M322 190H418" markerEnd="url(#arw)" />
        <text className="d-label" x="370" y="176" textAnchor="middle">
          definition JSON
        </text>
        <path
          className="d-db"
          d="M430 132c0-11 31-20 70-20s70 9 70 20v116c0 11-31 20-70 20s-70-9-70-20Z"
        />
        <path
          className="d-arrow-soft"
          d="M430 132c0 11 31 20 70 20s70-9 70-20"
          style={{ strokeDasharray: 'none' }}
        />
        <text className="d-title" x="500" y="196" textAnchor="middle">
          Your database
        </text>
        <text className="d-sub" x="500" y="216" textAnchor="middle">
          Postgres
        </text>
        <path className="d-arrow d-flow" d="M572 190H656" markerEnd="url(#arw)" />
        <text className="d-label" x="614" y="176" textAnchor="middle">
          load + run
        </text>
        <rect className="d-box" x="668" y="30" width="352" height="300" rx="18" />
        <text className="d-title" x="692" y="66">
          Your backend
        </text>
        <text className="d-sub" x="692" y="86">
          a Node.js worker you deploy
        </text>
        <rect className="d-mit" x="688" y="108" width="312" height="66" rx="12" />
        <text className="d-mono" x="706" y="136">
          workflow-core
        </text>
        <text className="d-small" x="706" y="156">
          format, runtime, built-in steps
        </text>
        <rect className="d-tag-mit" x="926" y="122" width="58" height="20" rx="10" />
        <text className="d-tag-mit-t" x="955" y="136" textAnchor="middle">
          MIT
        </text>
        <rect className="d-pill" x="688" y="190" width="150" height="32" rx="16" />
        <text className="d-small" x="763" y="211" textAnchor="middle">
          storage adapter
        </text>
        <rect className="d-pill" x="850" y="190" width="150" height="32" rx="16" />
        <text className="d-small" x="925" y="211" textAnchor="middle">
          queue adapter
        </text>
        <rect className="d-pill" x="688" y="232" width="150" height="32" rx="16" />
        <text className="d-small" x="763" y="253" textAnchor="middle">
          credentials
        </text>
        <rect className="d-pill" x="850" y="232" width="150" height="32" rx="16" />
        <text className="d-small" x="925" y="253" textAnchor="middle">
          your custom steps
        </text>
        <path className="d-arrow" d="M925 266v22" markerEnd="url(#arw)" />
        <text className="d-label" x="1000" y="310" textAnchor="end">
          calls email, Slack, CRM, HTTP
        </text>
        <text className="d-none" x="520" y="378" textAnchor="middle">
          KraftWizard servers in the loop: none
        </text>
      </svg>
      <svg className="ws-tall" viewBox="0 0 360 700" role="img" aria-hidden="true">
        <defs>
          <marker
            id="arwT"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="8"
            markerHeight="8"
            orient="auto-start-reverse"
          >
            <path d="M0 0 10 5 0 10z" fill="var(--kw-flow)" />
          </marker>
        </defs>
        <rect className="d-box" x="10" y="10" width="340" height="170" rx="18" />
        <text className="d-title" x="30" y="44">
          Your app
        </text>
        <text className="d-sub" x="30" y="64">
          in your users’ browser
        </text>
        <rect className="d-paid" x="26" y="84" width="308" height="70" rx="12" />
        <text className="d-mono" x="44" y="113">
          workflow-builder
        </text>
        <text className="d-small" x="44" y="134">
          the visual editor
        </text>
        <rect className="d-tag-paid" x="258" y="98" width="62" height="20" rx="10" />
        <text className="d-tag-paid-t" x="289" y="112" textAnchor="middle">
          PAID
        </text>
        <path className="d-arrow d-flow" d="M180 184v40" markerEnd="url(#arwT)" />
        <text className="d-label" x="192" y="208">
          definition JSON
        </text>
        <path
          className="d-db"
          d="M110 244c0-10 31-18 70-18s70 8 70 18v84c0 10-31 18-70 18s-70-8-70-18Z"
        />
        <text className="d-title" x="180" y="292" textAnchor="middle">
          Your database
        </text>
        <text className="d-sub" x="180" y="312" textAnchor="middle">
          Postgres
        </text>
        <path className="d-arrow d-flow" d="M180 350v40" markerEnd="url(#arwT)" />
        <text className="d-label" x="192" y="374">
          load + run
        </text>
        <rect className="d-box" x="10" y="398" width="340" height="250" rx="18" />
        <text className="d-title" x="30" y="432">
          Your backend
        </text>
        <text className="d-sub" x="30" y="452">
          a Node.js worker you deploy
        </text>
        <rect className="d-mit" x="26" y="470" width="308" height="66" rx="12" />
        <text className="d-mono" x="44" y="498">
          workflow-core
        </text>
        <text className="d-small" x="44" y="518">
          format, runtime, built-in steps
        </text>
        <rect className="d-tag-mit" x="262" y="484" width="58" height="20" rx="10" />
        <text className="d-tag-mit-t" x="291" y="498" textAnchor="middle">
          MIT
        </text>
        <rect className="d-pill" x="26" y="550" width="148" height="30" rx="15" />
        <text className="d-small" x="100" y="570" textAnchor="middle">
          storage
        </text>
        <rect className="d-pill" x="186" y="550" width="148" height="30" rx="15" />
        <text className="d-small" x="260" y="570" textAnchor="middle">
          queue
        </text>
        <rect className="d-pill" x="26" y="590" width="148" height="30" rx="15" />
        <text className="d-small" x="100" y="610" textAnchor="middle">
          credentials
        </text>
        <rect className="d-pill" x="186" y="590" width="148" height="30" rx="15" />
        <text className="d-small" x="260" y="610" textAnchor="middle">
          custom steps
        </text>
        <text className="d-none" x="180" y="684" textAnchor="middle">
          KraftWizard servers in the loop: none
        </text>
      </svg>
    </figure>
  );
}
