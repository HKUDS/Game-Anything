import { existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {priorAdoptions} from '../harness/cli/lib/reuse.mjs';
import { reuseFeedback } from '../harness/cli/lib/reuse-observe.mjs';

// Admission hashes the entire release evidence tree. Read later observations
// from a separate root without changing or supplementing admission evidence.
export function admittedReuseFeedback(games, env = process.env) {
  const root = env.GA_REUSE_EVIDENCE_ROOT || env.GA_RELEASE_EVIDENCE_ROOT;
  const inputs = games.flatMap(({ packageDir, manifest }) => {
    if (!root) return [{ packageDir }];
    const evidenceDir = path.resolve(root, manifest.id);
    const primary = { packageDir, evidenceDir };
    // Only the detached tree can opt into multiple runs. Never scan the
    // release tree or take a game directory from the observation itself.
    const runs = path.join(evidenceDir, 'runs');
    if (!env.GA_REUSE_EVIDENCE_ROOT || !lstatSync(evidenceDir, { throwIfNoEntry: false })?.isDirectory() ||
        !lstatSync(runs, { throwIfNoEntry: false })?.isDirectory()) return [primary];
    const additional = readdirSync(runs, { withFileTypes: true })
      .filter(entry => entry.isDirectory()).map(entry => entry.name).sort()
      .map(name => ({ packageDir, evidenceDir: path.join(runs, name), run: name }))
      .filter(run => existsSync(path.join(run.evidenceDir, 'qa/reuse/observation.json')));
    if (!additional.length || existsSync(path.join(evidenceDir, 'qa/reuse/observation.json'))) additional.unshift(primary);
    return additional;
  });
  return collectReuseFeedback(inputs, { scope: 'hub-admitted-builds' });
}

/** Keep distinct observations within the selected admission scope. Ranking groups them by derivative build. */
export function collectReuseFeedback(games, { scope = 'local-observation' } = {}) {
  const uses = [];
  const skipped = [];
  const seen = new Map();
  for (const { packageDir, evidenceDir, run, automatic } of games) {
    try {
      const report = reuseFeedback(packageDir, { evidenceDir, localRecommendations:scope==='local-observation' && automatic===true });
      if (run && !report.observation) {
        skipped.push({ package: report.game, run, reason: report.evidenceStatus });
        continue;
      }
      const derivative = { id: report.game, title: report.title, buildDigest: report.buildDigest };
      const sourceUses = report.modules.map((module) => ({ ...module, kind: 'component',
        observationResult: report.observation?.result ?? null, observation: report.observation,
        evidenceStatus: module.evidenceStatus ?? report.evidenceStatus }));
      if (report.starter) sourceUses.push({ ...report.starter, kind: 'starter', revision: report.starter.buildDigest,
        selected: true, effectiveContribution: 'unverified',
        observationResult: report.observation?.result ?? null, observation: report.observation });
      for (const shown of report.recommended) {
        if (!sourceUses.some((use) => use.kind === shown.kind && use.id === shown.id && use.revision === shown.revision)) {
          sourceUses.push({ ...shown, selected: false, executedDuringInput: false, effectiveContribution: 'unverified' });
        }
      }
      for (const use of sourceUses) {
        // Separate routes on one build can disagree. Dropping all but the
        // first report makes the recommendation depend on directory order.
        const identity = JSON.stringify([report.game, report.buildDigest, use.kind,
          use.id, use.revision, use.observation?.sha256]);
        // Detached playback evidence may contain no discovery receipt.
        // Missing evidence must not contradict another copy of the same observation.
        const recommended = report.recommended.length ? report.recommended.some(shown =>
          shown.kind === use.kind && shown.id === use.id && shown.revision === use.revision) : null;
        const previous = seen.get(identity);
        if (previous) {
          if (previous.recommended === null || recommended === true) previous.recommended = recommended;
          continue;
        }
        const row = { ...use, derivative, recommended };
        seen.set(identity, row);
        uses.push(row);
      }
    } catch (error) { skipped.push({ package: path.basename(packageDir), reason: error.message }); }
  }
  return { version: 1, scope, uses, skipped,
    limitation: 'Only the listed local or admitted derivative builds are represented. Runtime calls are not proof of useful contribution. AGX ingestion and independent usefulness review are separate.' };
}

// Keep the full function trace in feedback.json. Ranking needs case attribution
// and file boundaries (especially starter vs vendor and bundled components).
function shareable(data) {
  const { version,scope,uses,skipped,limitation,experiences,contributions }=data;
  // Only legacy shared records have an existing release path. Local R2
  // reports and their arbitrary metadata never enter a public snapshot.
  const publicRows=rows=>rows.filter(row=>row.schemaVersion!==2);
  return {version,scope,uses,skipped,limitation,
    ...(contributions && {contributions:publicRows(contributions)}),
    ...(experiences && {experiences:publicRows(experiences).filter(row=>row.scope==='shared')})};
}

export function catalogFeedback(data) {
  data = shareable(data);
  return { ...data, uses: data.uses.map(use => {
    if (!Array.isArray(use.calls) || !use.calls.length) return use;
    const totals = new Map();
    for (const call of use.calls) {
      // Never turn malformed, ambiguous or overflowing evidence into valid votes.
      if (!Number.isSafeInteger(call?.count) || call.count < 1 || typeof call.file !== 'string' ||
          (call.caseId !== undefined && typeof call.caseId !== 'string')) return use;
      const { caseId, file, sha256, scriptSha256 } = call;
      const key = JSON.stringify([caseId, file, sha256, scriptSha256]);
      const count = (totals.get(key)?.count ?? 0) + call.count;
      if (!Number.isSafeInteger(count)) return use;
      totals.set(key, { ...(caseId !== undefined && { caseId }), file, sha256, scriptSha256, count });
    }
    return { ...use, callDetail: 'file-totals', calls: [...totals.values()] };
  }) };
}


// The generated authors.html report is author-facing; zh-CN stays the default
// (existing tests and links), vi is written alongside as authors.vi.html.
const FEEDBACK_COPY = {
  'zh-CN': {
    title: '作品来源与使用反馈',
    headers: ['来源作者 / 作品', '来源 / 版本', '衍生作品 / 构建', '推荐', '选用', '实际执行', '有效贡献'],
    invalidCalls: '调用记录与组件不符，需重新观测',
    unknownAttribution: '调用归属未知', called: '已调用', notCalled: '未见调用',
    repeated: '多组选项重复相同按钮序号，请复查盲选能否通关',
    incomplete: '路线未完成',
    viewRoutes: (n) => `查看 ${n} 条路线`,
    executed: '已执行', unproven: '未证实执行',
    noDiff: '初始操作未观察到可见差异',
    paramCompare: '操作参数对照', firstCompare: '首轮操作对照',
    compare: '对照', off: '关闭时', optional: '可选', original: '原始操作',
    outcomeUnknown: '结局未知', restored: '恢复后复现。体验收益待验证。',
    selectionImported: '原样导入，不计推荐权重',
    selectionComponentOnly: '仅组件目录有变更，未见新组件调用，不计推荐权重',
    selectionVendor: '仅调用 vendor 目录中的依赖，不计推荐权重',
    selectionInherited: '随整作继承', yes: '是', no: '否', unrecorded: '未记录',
    adoptedNotKept: '曾采用，当前构建未保留',
    unknownAuthor: '未标明作者', whole: '整作', component: '组件',
    version: '版本', viewBuild: '查看构建版本',
    calledDuring: '输入期间已调用', pending: '待独立对照',
    scopeLocal: '本地观察', scopeAdmitted: '已准入作品',
    scopePara: (scope) => `范围：${scope}。每行对应一个来源版本和一个衍生构建；推荐、选用、输入期间执行分别记录。路线的 PASS / FAIL 表示实测是否符合预期，玩家输赢由游戏规则决定。安装、加载或通关均不直接算有效贡献。`,
    effectivePara: '有效贡献需要对照原作的新决策、规则后果、关键事件画面及去除组件后的差异。运行记录来自供给端；有效贡献仍待独立对照。',
  },
  vi: {
    title: 'Nguồn gốc tác phẩm và phản hồi sử dụng',
    headers: ['Tác giả nguồn / Tác phẩm', 'Nguồn / Phiên bản', 'Tác phẩm phái sinh / Bản dựng', 'Đề xuất', 'Được chọn', 'Thực thi thực tế', 'Đóng góp hiệu quả'],
    invalidCalls: 'Bản ghi gọi không khớp thành phần, cần quan sát lại',
    unknownAttribution: 'Không rõ thuộc lượt gọi nào', called: 'Đã gọi', notCalled: 'Chưa thấy gọi',
    repeated: 'Nhiều nhóm lựa chọn lặp lại cùng số thứ tự nút, hãy kiểm tra lại việc chọn mù có qua được không',
    incomplete: 'Tuyến chưa hoàn thành',
    viewRoutes: (n) => `Xem ${n} tuyến`,
    executed: 'Đã thực thi', unproven: 'Chưa chứng minh đã thực thi',
    noDiff: 'Thao tác ban đầu không thấy khác biệt rõ',
    paramCompare: 'Đối chiếu tham số thao tác', firstCompare: 'Đối chiếu thao tác vòng đầu',
    compare: 'Đối chiếu', off: 'Khi tắt', optional: 'có thể chọn', original: 'Thao tác gốc',
    outcomeUnknown: 'chưa rõ kết cục', restored: 'Khôi phục rồi tái hiện. Lợi ích trải nghiệm chờ kiểm chứng.',
    selectionImported: 'Nhập nguyên trạng, không tính trọng số đề xuất',
    selectionComponentOnly: 'Chỉ thư mục thành phần thay đổi, chưa thấy gọi thành phần mới, không tính trọng số đề xuất',
    selectionVendor: 'Chỉ gọi phụ thuộc trong thư mục vendor, không tính trọng số đề xuất',
    selectionInherited: 'Kế thừa theo toàn bộ tác phẩm', yes: 'Có', no: 'Không', unrecorded: 'Chưa ghi',
    adoptedNotKept: 'Từng dùng, bản dựng hiện tại không giữ',
    unknownAuthor: 'Chưa ghi tác giả', whole: 'Toàn bộ tác phẩm', component: 'Thành phần',
    version: 'Phiên bản', viewBuild: 'Xem phiên bản bản dựng',
    calledDuring: 'Đã gọi trong lúc nhập', pending: 'Chờ đối chiếu độc lập',
    scopeLocal: 'Quan sát tại máy', scopeAdmitted: 'Tác phẩm đã được nhận',
    scopePara: (scope) => `Phạm vi: ${scope}. Mỗi hàng ứng với một phiên bản nguồn và một bản dựng phái sinh; đề xuất, được chọn và thực thi trong lúc nhập được ghi riêng. PASS / FAIL của tuyến cho biết đo thực tế có khớp kỳ vọng không, thắng thua của người chơi do luật game quyết định. Cài đặt, tải hay qua màn đều không trực tiếp tính là đóng góp hiệu quả.`,
    effectivePara: 'Đóng góp hiệu quả cần đối chiếu với nguyên tác về quyết định mới, hệ quả luật, hình ảnh sự kiện then chốt và khác biệt sau khi bỏ thành phần. Bản ghi chạy đến từ phía cung cấp; đóng góp hiệu quả vẫn chờ đối chiếu độc lập.',
  },
};
const feedbackCopy = (lang) => FEEDBACK_COPY[lang] ?? FEEDBACK_COPY['zh-CN'];

const escape = (value) => String(value ?? '—').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
function inputDetails(use, c) {
  if (use.evidenceStatus === 'invalid-component-calls') return `<br><small>${c.invalidCalls}</small>`;
  const cases = use.observation?.cases;
  if (!Array.isArray(cases) || !cases.length) return '';
  // Older traces have no case IDs. Never spread one recorded call over every route.
  const calls = Array.isArray(use.calls) ? use.calls : [];
  const ids = new Set(cases.map(row => row.id));
  const attributed = ids.size === cases.length && cases.every(row => typeof row.id === 'string' && row.id.trim()) &&
    calls.every(call => ids.has(call?.caseId) && Number.isSafeInteger(call.count) && call.count > 0);
  const called = new Set(calls.map(call => call?.caseId));
  const rows = cases.map(row => {
    const activity = !attributed ? c.unknownAttribution : called.has(row.id) ? c.called : c.notCalled;
    return `<li><strong>${escape(row.id)}</strong> · ${escape(row.status)} · ${activity}` +
      (Array.isArray(row.repeatedChoiceOrder) && row.repeatedChoiceOrder.length
        ? ` · ${c.repeated}` : '') +
      (row.incompletePlayerRoute ? ` · ${c.incomplete}` : '') +
      (row.failure ? `<br><small>${escape(row.failure)}</small>` : '') + '</li>';
  });
  return `<details class="routes"><summary>${c.viewRoutes(cases.length)}</summary><ul>${rows.join('')}</ul></details>`;
}

function localLineage(data, c) {
  if(data.scope!=='local-observation') return '';
  return (data.inheritance ?? []).map(row=>{
    if(row.unavailable) return '<p>'+escape(row.reason)+'</p>';
    const links=(row.origins ?? []).map((n,i)=>'<li>'+[n.kind,n.id,n.catalogRevision,n.source.revision,
      n.source.entry,n.source.fileDigest,n.derivedDigest,n.upstream && JSON.stringify(n.upstream), row.credits?.[i]?.executed?c.executed:c.unproven]
      .filter(Boolean).map(escape).join(' · ')+'</li>').join('');
    return '<details><summary>'+[row.caseId,row.platform,row.buildDigest,'L'+row.level].map(escape).join(' · ')+
      '</summary><ul>'+links+'</ul><small>'+escape(JSON.stringify(row.dimensions))+' '+escape(row.evidence.join(' '))+'</small></details>';
  }).join('');
}


// Local exports may combine the creator's private replays with the matching
// recommendation. Admitted catalogue builds never read these files.
export async function collectAuthorFeedback(dirs,env=process.env) {
  const {automaticEvidence}=await import('../harness/cli/lib/automatic.mjs');
  const {compareOpening}=await import('../harness/cli/lib/creation/history.mjs');
  const inputs=dirs.map(packageDir=>({packageDir,automatic:true,
    evidenceDir:existsSync(path.join(packageDir,'qa/reuse/observation.json'))?undefined:automaticEvidence(packageDir,env)}));
  const data=collectReuseFeedback(inputs);
  data.openings=[];
  data.previouslyAdoptedNotInstalled=[];
  for(const {packageDir} of inputs) {
    const previous=priorAdoptions(packageDir);
    if(previous.length) {
      try {
        const report=reuseFeedback(packageDir);
        for(const r of previous) if(!report.modules.some(m=>m.id===r.id && m.revision===r.revision && m.installed))
          data.previouslyAdoptedNotInstalled.push({...r,game:report.game,derivativeBuild:report.buildDigest});
      } catch { /* Invalid packages are already recorded under skipped. */ }
    }
    const row=await compareOpening(packageDir,env);
    if(row?.status!=='compared') continue;
    for(const use of data.uses) {
      if(use.derivative.id!==row.game || use.derivative.buildDigest!==row.build || use.kind!=='component') continue;
      const credit=row.credits.find(c=>c.id===use.id && c.revision===use.revision);
      if(!credit || !use.selected || !use.executedDuringInput || use.observationResult!=='PASS') continue;
      data.openings.push({derivativeBuild:row.build,id:use.id,revision:use.revision,actions:row.results.flatMap(r=>{
        const comparison=r.effects.find(e=>e.id===use.id && e.observed);
        return comparison?[{action:r.action,parameter:comparison.parameter,platform:r.platform,before:comparison.without.length,after:r.next.length,
          outcome:r.outcome,without:comparison.withoutOutcome,evidence:comparison.evidence}]:[];
      })});
    }
  }
  return data;
}

function openingDetails(data,use,c) {
  if(data.scope!=='local-observation') return '';
  const row=data.openings?.find(c=>c.derivativeBuild===use.derivative.buildDigest && c.id===use.id && c.revision===use.revision);
  if(!row) return '';
  if(!row.actions.length) return `<small>${c.noDiff}</small><br>`;
  return '<details open><summary>'+(row.actions.some(a=>a.parameter)?c.paramCompare:c.firstCompare)+'</summary>'+row.actions.map(a=>
    '<p>'+escape(a.action)+' · '+escape(a.platform)+'<br>'+(a.parameter?c.compare+' '+escape(a.parameter)+' · ':c.off+' ')+escape(a.without ?? c.outcomeUnknown)+'，'+c.optional+' '+escape(a.before)+
    '<br>'+c.original+' '+escape(a.outcome ?? c.outcomeUnknown)+'，'+c.optional+' '+escape(a.after)+'</p>').join('')+
    '<small>'+c.restored+'</small></details>';
}

export function feedbackHTML(data, lang = 'zh-CN') {
  const c = feedbackCopy(lang);
  const headers = c.headers;
  const rows = data.uses.map(use => {
    const selection = use.samePlayableFiles === true ? c.selectionImported
      : use.componentOnlyNoInput ? c.selectionComponentOnly
      : use.vendorOnly ? c.selectionVendor
      : use.inherited ? c.selectionInherited : use.selected ? c.yes : c.no;
    const cells = [
      `${escape(use.author ?? c.unknownAuthor)}${use.licenseNotice ? '<br><small>' + escape(use.licenseNotice) + '</small>' : ''}<br><small>${escape(use.game ?? use.id)}</small>`,
      `${use.kind === 'starter' ? c.whole : c.component} / ${escape(use.id)}<details><summary>${c.version} ${escape(String(use.revision ?? '').slice(0, 18))}…</summary><small>${escape(use.revision)}</small></details>`,
      `${escape(use.derivative.title)}<br><small>${escape(use.derivative.id)}</small><details><summary>${c.viewBuild}</summary><small>${escape(use.derivative.buildDigest)}</small></details>`,
      use.recommended === true ? c.yes : use.recommended === false ? c.no : c.unrecorded,
      data.scope==='local-observation' && use.kind==='component' && !use.selected &&
        data.previouslyAdoptedNotInstalled?.some(r=>r.id===use.id && r.revision===use.revision &&
          r.game===use.derivative.id && r.derivativeBuild===use.derivative.buildDigest)
        ? c.adoptedNotKept : selection,
      `${use.executedDuringInput ? c.calledDuring : c.unproven}<br><small>${escape(use.observationResult)}</small>${inputDetails(use, c)}`,
      openingDetails(data,use,c)+((data.contributions ?? []).filter(row => row.resourceId === use.id && row.revision === use.revision &&
        row.derivativeBuild === use.derivative.buildDigest && (row.kind === 'game') === (use.kind === 'starter'))
        .map(row => '<details><summary>' + escape(row.platform) + ' / ' + escape(row.scenario) + '</summary>' +
          Object.entries(row.dimensions).map(([key,value]) => escape(key) + ' · ' + escape(value)).join('<br>') +
          '<br><small>' + escape(row.limitations.join(' ')) + '</small></details>').join('') || c.pending),
    ];
    return '<tr>' + cells.map((cell, i) => `<td data-label="${headers[i]}">${cell}</td>`).join('') + '</tr>';
  }).join('\n');
  return `<!doctype html><html lang="${lang === 'vi' ? 'vi' : 'zh-CN'}"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${c.title}</title><style>body{font:16px/1.6 system-ui;margin:32px;background:#faf7ef;color:#352e26}h1{font:36px Georgia,serif}p{max-width:78ch}table{border-collapse:collapse;width:100%;min-width:1050px;background:#fffdf8}th,td{text-align:left;padding:14px;border-bottom:1px solid #dfd6c7;vertical-align:top}small{color:#766956;overflow-wrap:anywhere}th{background:#eee5d5;white-space:nowrap}details{font-size:13px;margin-top:6px}summary{cursor:pointer;color:#766956}td:nth-child(2),td:nth-child(3){max-width:260px}.table{overflow:auto}td{overflow-wrap:anywhere}.routes ul{padding-left:18px}.routes li{margin:8px 0}
@media(max-width:1100px){body{margin:16px}h1{font-size:28px}table,tbody,tr,td{display:block;min-width:0}thead{position:absolute;clip-path:inset(50%);width:1px;overflow:hidden}tr{margin-bottom:20px;border-top:3px solid #766956}td:nth-child(2),td:nth-child(3){max-width:none}td:before{content:attr(data-label);display:block;font-size:13px;color:#766956}}</style><h1>${c.title}</h1>${localLineage(data, c)}<p>${escape(c.scopePara(data.scope === 'local-observation' ? c.scopeLocal : data.scope === 'hub-admitted-builds' ? c.scopeAdmitted : data.scope))}</p><p>${c.effectivePara}</p><div class="table"><table><thead><tr>${headers.map(label => `<th>${label}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div><p>${escape(data.limitation)}</p></html>`;
}

export function writeReuseFeedback(out, data) {
  if (data.scope !== 'local-observation') data = shareable(data);
  mkdirSync(out, { recursive: true });
  writeFileSync(path.join(out, 'feedback.json'), JSON.stringify(data, null, 2) + '\n');
  writeFileSync(path.join(out, 'authors.html'), feedbackHTML(data));
  writeFileSync(path.join(out, 'authors.vi.html'), feedbackHTML(data, 'vi'));
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  const at = args.indexOf('--out');
  if (at < 1 || at !== args.length - 2) throw new Error('usage: node gamehub/reuse-feedback.mjs <game-dir>... --out <new-directory>');
  const out = path.resolve(args[at + 1]);
  if (existsSync(out)) throw new Error('Choose an unused feedback directory');
  const data = await collectAuthorFeedback(args.slice(0, at));
  writeReuseFeedback(out, data);
  console.log(JSON.stringify({ out, uses: data.uses.length, skipped: data.skipped }, null, 2));
}
