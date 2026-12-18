export const SETTINGS_STYLES = `/* Settings is the boppin apps' grouped list: rows start at 52 px with 17 px type. "Open links in" unfolds in place. */
.settings{flex:1;width:100%;max-width:600px;margin:0 auto;padding:16px 20px 32px}
.settings .back{margin-left:-4px}
.group{margin-top:20px;border:1px solid var(--line-strong);border-radius:14px;overflow:hidden}
.row{display:flex;align-items:center;gap:14px;min-height:52px;padding:8px 16px;font-size:17px;line-height:1.25;color:var(--fg);text-decoration:none;cursor:pointer;
  transition:background-color .15s ease}
.row:hover{background:var(--highlighted-row)}
.row:active{background:var(--pressed-row)}
.row:focus-visible{outline-offset:-2px;border-radius:14px}
.group>.row+.row{border-top:1px solid var(--line)}
.row .name{flex:1;min-width:0;overflow-wrap:anywhere}
.row .value{flex:none;color:var(--muted)}
.row .end{flex:none;width:18px;height:18px;margin-left:-6px;color:var(--muted);transition:transform .2s ease}
.row .ic{flex:none;color:var(--fg)}
.row .tick{flex:none;width:20px;height:20px}
.row[aria-current] .name{font-weight:600}
.open-links summary{list-style:none}
.open-links summary::-webkit-details-marker{display:none}
.open-links[open] summary{background:var(--fill)}
.open-links[open] .folds{transform:rotate(180deg)}
.open-links ul{margin:0;padding:0;list-style:none;border-top:1px solid var(--line)}
.open-links li+li{border-top:1px solid var(--line)}
/* The card for the boppin app ends the page: the icon beside its title and line, its store buttons sharing a line under them. */
.app-card{margin-top:20px;padding:16px;border:1px solid var(--line-strong);border-radius:14px;display:grid;grid-template-columns:56px minmax(0,1fr);gap:2px 14px;align-items:center}
.app-card .icon{grid-row:1/span 2;display:block;width:56px;height:56px;border-radius:13px;border:1px solid var(--line-strong)}
.app-card h2{align-self:end;font-size:19px;font-weight:600;letter-spacing:-.01em;line-height:1.25}
.app-card p{align-self:start;font-size:15px;line-height:1.35;color:var(--muted)}
.app-card .stores{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.app-card .btn{flex:1;min-width:max-content;padding:0 14px}
.app-card .btn svg{flex:none}
@media (min-width:880px){.settings{padding-top:40px}}`;
