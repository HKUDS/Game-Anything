import { CHAT, PEOPLE, REASONS } from '../case.js';

const zh = {
  title: '异议！', subtitle: '辩方案卷', intro: '争取无罪判决：问题违规就反对并说出理由，合规就放过。',
  detail: '理由选错比不反对更糟。虚构法庭，依美国《联邦证据规则》（FRE 103）。',
  reaction: '反应时间', easy: '轻松 5 秒', normal: '标准 3.5 秒', hard: '高手 2 秒',
  begin: '开庭', continue: '听第一问', act: '第 {current} 幕 / 共 {total} 幕', question: '{current}/{total} 问', actShort: '第{n}幕',
  caseNumber: '第 {number} 案', locked: '先完成第1案',
  roles: { judge: '法官', witness: '证人', prosecutor: '检察官', player: '你' },
  patience: '耐心', jury: '陪审团', soundOn: '声音：开', soundOff: '声音：关', once: '1/1',
  juryDue: '{current}/{total}问', juryBehind: '落后', juryFinal: '最后一问', patienceLow: '最后警告',
  causeContempt: '法官耐心耗尽：0 / 5。', causeJury: '陪审团只有 {jury} 分，第 {total} 问结束时需要 {target} 分。',
  gallery: '旁听席', streak: '连对',
  listen: '听…', seconds: '{n} 秒', pass: '放过', space: '␣',
  call: '先喊，再选理由', choose: '选一个理由。', object: '异议！', stall: '异议！呃……',
  right: '判对', denied: '驳回', denialSplash: '驳回！', missed: '漏了', perfect: '卡点完美',
  objectionReason: '异议！{reason}！', sustained: '异议成立。检察官，请换个问法。',
  fullAdmitted: '异议成立。十二号短片排除。书记员，请调出双方已确认来源的十二号 B 完整录像。',
  cropAdmitted: '十二号 A 短片已播放。庭审记录以刚才播放的版本为准。',
  recordLabel: '陪审团记录', emptyTrolley: '空车', exhibitNote: '证物 {id}',
  early: '驳回。问题还没问完，看不出毛病。', noGround: '驳回。律师，反对要说出具体理由。',
  wrongGround: '驳回。律师，理由不对。', properQuestion: '驳回。这个问题没有毛病。', lastWarning: '驳回。律师，这是最后一次警告。', noReason: '没说理由',
  wrongHead: '你喊了「{said}」，应该是「{right}」 · 法官耐心 −1', earlyHead: '喊早了 · 法官耐心 −1',
  properHead: '这句该放过 · 法官耐心 −1', missedHead: '这句该反对：「{right}」', goodHead: '放过，回答对你有利',
  passedHead: '放过，问题合规', premature: '喊早了', mistaken: '反对了合规问题', didNotObject: '没有反对', said: '喊了「{said}」',
  waitForGround: '等理由出现，再以「{right}」反对', groundsRule: '异议必须及时说明具体理由（FRE 103(a)(1)(B)）。',
  coachPass: '先听完。合规的问题就按<b>放过</b>，也可以按回车。',
  coachCross: '现在是<b>交叉询问</b>。听到「对吧」也可以放过。',
  coachManager: '店长<b>那晚不在店里</b>。让他猜，就按 <b>4 没亲眼见</b>。',
  coachFirst: '{hint}？按 <b>{key} {reason}</b>。',
  helps: '这个回答对辩方有利！', verdictSheet: '程序判决书', copy: '复制判决书', copied: '已复制', copyFailed: '复制失败',
  again: '再开一庭', nextCase: '继续第二案', docketBack: '返回案卷',
  mistakeTitle: '你的程序失误', clean: '庭审记录无误。', mistakeLine: '你{wrong}，应当：{right}。',
  stats: { sustained: '异议成立', perfect: '卡点完美', missed: '漏掉', denied: '被驳回', streak: '最高连对' },
  verdicts: {
    contempt: ['藐视法庭', '法官请你离席。{name}的案子将由另一位律师接手。'],
    acquit: ['无罪', '陪审团没被说服。{name}走出了法庭。'],
    hung: ['陪审团僵持', '陪审团意见不一，案子要重新审。'],
    guilty: ['有罪', '检察官的证据一条条进了记录，陪审团信了。'],
  },
  reasons: {
    ...Object.fromEntries(Object.entries(REASONS).map(([id, { name, hint }]) => [id, [name, hint]])),
    character: ['旧事证明品行', '只用旧事推断这次也会做'], expert: ['专家超出范围', '资历、数据或方法撑不住结论'],
    authentication: ['证物未鉴真', '没有证据证明就是检方所称的那件'],
  },
  people: { ...PEOPLE, registrar: '证人 · 沈苓', dispatcher: '证人 · 郑遥', custodian: '证人 · 费弥', analyst: '证人 · 谢澄',
    juror0: '陪审团', reporter1: '记者席 · 直播中', spec2: '旁听席', stenographer: '书记员' },
  chat: { ...CHAT, record: ['推车是空的！', '原片里箱子还在！', '陪审团看到完整版了'], crop: ['等等，车板呢？', '就放了这一小段？'] },
};

const en = {
  title: 'Objection!', subtitle: 'Defense docket', intro: 'Win an acquittal: object to a question that breaks a rule and name the ground; let proper ones stand.',
  detail: 'A wrong ground costs more than holding back. A fictional court under the U.S. Federal Rules of Evidence (FRE 103).',
  reaction: 'Reaction time', easy: 'Relaxed · 5 s', normal: 'Standard · 3.5 s', hard: 'Expert · 2 s',
  begin: 'Call to order', continue: 'Hear the first question', act: 'Act {current} of {total}', question: 'Q{current}/{total}', actShort: 'Act {n}',
  caseNumber: 'Case {number}', locked: 'Finish Case 1 to unlock',
  roles: { judge: 'Judge', witness: 'Witness', prosecutor: 'Prosecutor', player: 'You' },
  patience: 'Patience', jury: 'Jury', soundOn: 'Sound on', soundOff: 'Sound off', once: 'once',
  juryDue: 'Q{current}/{total}', juryBehind: 'Behind', juryFinal: 'Last call', patienceLow: 'Last warning',
  causeContempt: 'Patience ran out: the judge reached 0 of 5.', causeJury: 'The jury stood at {jury}; {target} was needed by question {total}.',
  gallery: 'Gallery', streak: 'Objection streak',
  listen: 'Listen', seconds: '{n} s', pass: 'Pass', space: '␣',
  call: 'Call, then pick a ground', choose: 'Choose a ground.', object: 'Objection!', stall: 'Objection! Uh…',
  right: 'Sustained', denied: 'Overruled', denialSplash: 'Overruled!', missed: 'Missed', perfect: 'Perfect timing',
  objectionReason: 'Objection! {reason}!', sustained: 'Sustained. Counsel, rephrase.',
  fullAdmitted: 'Sustained. Exclude the crop. Clerk, play Exhibit 12B. Both parties have confirmed the source of the full footage.',
  cropAdmitted: 'The jury has seen Exhibit 12A. That is the footage of record.',
  recordLabel: 'Jury record', emptyTrolley: 'Empty trolley', exhibitNote: 'Exhibit {id}',
  early: 'Overruled. The question hasn’t shown a problem yet.', noGround: 'Overruled. Counsel, state a specific ground.',
  wrongGround: 'Overruled. Wrong ground, counsel.', properQuestion: 'Overruled. The question is proper.', lastWarning: 'Overruled. Counsel, that is your last warning.', noReason: 'No ground stated',
  wrongHead: 'You called {said}. Use {right}. Judge patience −1', earlyHead: 'Too soon. Judge patience −1',
  properHead: 'Let this one stand. Judge patience −1', missedHead: 'You could have called {right}', goodHead: 'Proper question. The answer helps your client.',
  passedHead: 'Proper question', premature: 'called too soon', mistaken: 'objected to a proper question', didNotObject: 'let it stand', said: 'called {said}',
  waitForGround: 'Wait for the ground before calling {right}', groundsRule: 'A timely objection needs a specific ground (FRE 103(a)(1)(B)). ',
  coachPass: 'Let proper questions stand. Tap <b>Pass</b> or press Enter.',
  coachCross: 'This is <b>cross-examination</b>. You can let “didn’t you?” stand.',
  coachManager: 'The manager <b>was away that night</b>. If he’s asked to guess, press <b>4 No personal knowledge</b>.',
  coachFirst: '{hint}? Press <b>{key} {reason}</b>.',
  helps: 'That answer helps the defense!', verdictSheet: 'Verdict sheet', copy: 'Copy verdict', copied: 'Copied', copyFailed: 'Copy failed',
  again: 'Retry case', nextCase: 'Open Case 2', docketBack: 'Back to docket',
  mistakeTitle: 'Calls to review', clean: 'No missed calls.', mistakeLine: 'You {wrong}. Correct call: {right}.',
  stats: { sustained: 'Sustained', perfect: 'Perfect', missed: 'Missed', denied: 'Overruled', streak: 'Best streak' },
  verdicts: {
    contempt: ['Contempt', 'The judge removes you from court. Another lawyer will take over {name}’s case.'],
    acquit: ['Not guilty', 'The jury wasn’t convinced. {name} walks out of court.'],
    hung: ['Hung jury', 'The jurors cannot agree. The case will be tried again.'],
    guilty: ['Guilty', 'The prosecutor’s evidence went into the record. The jury was convinced.'],
  },
  reasons: {
    leading: ['Leading', 'Counsel supplies the answer'], hearsay: ['Hearsay', 'An out-of-court statement offered for its truth'],
    relevance: ['Relevance', 'Unrelated to any fact in issue'], speculation: ['No personal knowledge', 'The witness can only guess'],
    character: ['Propensity', 'A prior act offered just to show character'], expert: ['Expert scope', 'Qualification, data or method falls short'],
    authentication: ['Authentication', 'Missing link to the claimed exhibit'],
  },
  people: {
    prosecutor: 'Prosecutor · Song Lan', clerk: 'Witness · He', coworker: 'Witness · Wang', manager: 'Witness · Liu',
    judge: 'Judge Zhou', player: 'You · Lin Yi', registrar: 'Witness · Shen', dispatcher: 'Witness · Zheng',
    custodian: 'Witness · Fei', analyst: 'Witness · Xie', juror0: 'Jury', reporter1: 'Press · Live', spec2: 'Gallery',
    stenographer: 'Clerk',
  },
  chat: {
    waiting: ['Listen closely.', 'Anything wrong yet?', 'Wait for it.', 'Here comes the next question.'],
    hot: ['Object!', 'Did you catch that?', 'Now!', 'Counsel, wake up!', 'Right there!', 'Wait, what?'],
    falseAlarm: ['Object!', 'Was that allowed?', 'Come on, call it!'],
    sustained: ['Nice call!', 'That’s it!', 'Look at the prosecutor.', 'The defense caught it!', 'Good eye.'],
    perfect: ['Perfect timing!', 'What a reaction.', 'Right on the word.'],
    overruled: ['Oof.', 'Wrong ground!', 'Judge isn’t happy.', 'Easy, counsel.'],
    missed: ['That one needed a call!', 'It’s in the record now.', 'The jury heard it.', 'Missed it.'],
    passed: ['Good restraint.', 'That one was fine.', 'Let it stand.'],
    record: ['The trolley was empty!', 'The crate is still there!', 'The jury saw the full frame.'],
    crop: ['Wait, where is the trolley bed?', 'That’s all they played?'],
  },
};

const vi = {
  "title": "Phản đối!",
  "subtitle": "Hồ sơ bào chữa",
  "intro": "Giành phán quyết vô tội: câu hỏi vi phạm quy tắc thì phản đối và nêu lý do, hợp lệ thì cho qua.",
  "detail": "Chọn sai lý do còn tệ hơn không phản đối. Toà án hư cấu, theo Quy tắc Chứng cứ Liên bang Hoa Kỳ (FRE 103).",
  "reaction": "Thời gian phản ứng",
  "easy": "Thư thả · 5 giây",
  "normal": "Tiêu chuẩn · 3,5 giây",
  "hard": "Cao thủ · 2 giây",
  "begin": "Khai mạc phiên toà",
  "continue": "Nghe câu hỏi đầu tiên",
  "act": "Màn {current} / {total}",
  "question": "Câu {current}/{total}",
  "actShort": "Màn {n}",
  "caseNumber": "Vụ {number}",
  "locked": "Hoàn thành Vụ 1 để mở khoá",
  "roles": {
    "judge": "Thẩm phán",
    "witness": "Nhân chứng",
    "prosecutor": "Công tố viên",
    "player": "Bạn"
  },
  "patience": "Kiên nhẫn",
  "jury": "Bồi thẩm đoàn",
  "soundOn": "Âm thanh: bật",
  "soundOff": "Âm thanh: tắt",
  "once": "1/1",
  "juryDue": "Câu {current}/{total}",
  "juryBehind": "Đang thua",
  "juryFinal": "Câu cuối",
  "patienceLow": "Cảnh cáo cuối",
  "causeContempt": "Kiên nhẫn của thẩm phán cạn: 0 / 5.",
  "causeJury": "Bồi thẩm đoàn chỉ có {jury} điểm, kết thúc câu {total} cần {target} điểm.",
  "gallery": "Ghế khán giả",
  "streak": "Chuỗi đúng liên tiếp",
  "listen": "Nghe…",
  "seconds": "{n} giây",
  "pass": "Cho qua",
  "space": "␣",
  "call": "Hô trước, chọn lý do sau",
  "choose": "Chọn một lý do.",
  "object": "Phản đối!",
  "stall": "Phản đối! Ờ…",
  "right": "Chấp nhận",
  "denied": "Bác bỏ",
  "denialSplash": "Bác bỏ!",
  "missed": "Bỏ lỡ",
  "perfect": "Đúng thời điểm hoàn hảo",
  "objectionReason": "Phản đối! {reason}!",
  "sustained": "Phản đối được chấp nhận. Luật sư, xin hỏi lại cách khác.",
  "fullAdmitted": "Phản đối được chấp nhận. Loại bỏ đoạn ngắn số mười hai. Thư ký, xin mở đoạn ghi đầy đủ 12B hai bên đã xác nhận nguồn gốc.",
  "cropAdmitted": "Đoạn ngắn 12A đã phát. Hồ sơ phiên toà lấy bản vừa phát làm chuẩn.",
  "recordLabel": "Hồ sơ bồi thẩm đoàn",
  "emptyTrolley": "Xe trống",
  "exhibitNote": "Chứng vật {id}",
  "early": "Bác bỏ. Câu hỏi chưa hỏi xong, chưa thấy vấn đề.",
  "noGround": "Bác bỏ. Luật sư, phản đối phải nêu lý do cụ thể.",
  "wrongGround": "Bác bỏ. Luật sư, lý do không đúng.",
  "properQuestion": "Bác bỏ. Câu hỏi này không có vấn đề.",
  "lastWarning": "Bác bỏ. Luật sư, đây là cảnh cáo cuối cùng.",
  "noReason": "Không nêu lý do",
  "wrongHead": "Bạn hô “{said}”, lẽ ra phải là “{right}” · Kiên nhẫn thẩm phán −1",
  "earlyHead": "Hô sớm quá · Kiên nhẫn thẩm phán −1",
  "properHead": "Câu này nên cho qua · Kiên nhẫn thẩm phán −1",
  "missedHead": "Câu này nên phản đối: “{right}”",
  "goodHead": "Cho qua, câu trả lời có lợi cho bạn",
  "passedHead": "Cho qua, câu hỏi hợp lệ",
  "premature": "hô sớm quá",
  "mistaken": "phản đối câu hỏi hợp lệ",
  "didNotObject": "không phản đối",
  "said": "hô “{said}”",
  "waitForGround": "Chờ lý do xuất hiện, rồi phản đối bằng “{right}”",
  "groundsRule": "Phản đối phải kịp thời nêu lý do cụ thể (FRE 103(a)(1)(B)).",
  "coachPass": "Nghe hết trước. Câu hỏi hợp lệ thì bấm <b>Cho qua</b>, cũng có thể bấm Enter.",
  "coachCross": "Giờ là <b>thẩm vấn chéo</b>. Nghe “đúng không” cũng có thể cho qua.",
  "coachManager": "Quản lý <b>đêm đó không ở cửa hàng</b>. Bắt ông ấy đoán thì bấm <b>4 Không tận mắt thấy</b>.",
  "coachFirst": "{hint}? Bấm <b>{key} {reason}</b>.",
  "helps": "Câu trả lời này có lợi cho bên bào chữa!",
  "verdictSheet": "Bản án thủ tục",
  "copy": "Sao chép bản án",
  "copied": "Đã sao chép",
  "copyFailed": "Sao chép thất bại",
  "again": "Mở lại phiên toà",
  "nextCase": "Tiếp tục vụ thứ hai",
  "docketBack": "Về hồ sơ vụ án",
  "mistakeTitle": "Sai sót thủ tục của bạn",
  "clean": "Hồ sơ phiên toà không có sai sót.",
  "mistakeLine": "Bạn {wrong}, lẽ ra phải: {right}.",
  "stats": {
    "sustained": "Phản đối được chấp nhận",
    "perfect": "Đúng thời điểm hoàn hảo",
    "missed": "Bỏ lỡ",
    "denied": "Bị bác bỏ",
    "streak": "Chuỗi đúng cao nhất"
  },
  "verdicts": {
    "contempt": [
      "Coi thường toà",
      "Thẩm phán mời bạn rời ghế. Vụ của {name} sẽ do luật sư khác tiếp nhận."
    ],
    "acquit": [
      "Vô tội",
      "Bồi thẩm đoàn không bị thuyết phục. {name} bước ra khỏi toà."
    ],
    "hung": [
      "Bồi thẩm đoàn bế tắc",
      "Bồi thẩm đoàn không thống nhất, vụ án phải xét xử lại."
    ],
    "guilty": [
      "Có tội",
      "Chứng cứ của công tố viên từng mục vào hồ sơ, bồi thẩm đoàn tin rồi."
    ]
  },
  "reasons": {
    "leading": [
      "Dẫn dắt",
      "Câu hỏi đã nhét sẵn đáp án"
    ],
    "hearsay": [
      "Chứng cứ truyền văn (hearsay)",
      "Thuật lại lời người khác nói ngoài toà"
    ],
    "relevance": [
      "Không liên quan",
      "Lôi chuyện không liên quan đến vụ án"
    ],
    "speculation": [
      "Không tận mắt thấy",
      "Nhân chứng chỉ được nói điều tận mắt thấy, tận tai nghe"
    ],
    "character": [
      "Việc cũ chứng minh phẩm hạnh",
      "Chỉ dùng việc cũ suy đoán lần này cũng làm"
    ],
    "expert": [
      "Chuyên gia vượt phạm vi",
      "Tư cách, dữ liệu hoặc phương pháp không đỡ nổi kết luận"
    ],
    "authentication": [
      "Chứng vật chưa xác thực",
      "Không có bằng chứng chứng minh đúng là vật bên công tố nêu"
    ]
  },
  "people": {
    "prosecutor": "Công tố viên · Tống Lam",
    "clerk": "Nhân chứng · Nhân viên cửa hàng tiện lợi Tiểu Hà",
    "coworker": "Nhân chứng · Đồng nghiệp bị cáo chị Vương",
    "manager": "Nhân chứng · Quản lý lão Lưu",
    "judge": "Thẩm phán · Lão Chu",
    "player": "Bạn · Luật sư bào chữa Lâm Nhất",
    "registrar": "Nhân chứng · Thẩm Linh",
    "dispatcher": "Nhân chứng · Trịnh Dao",
    "custodian": "Nhân chứng · Phí Di",
    "analyst": "Nhân chứng · Tạ Trừng",
    "juror0": "Bồi thẩm đoàn",
    "reporter1": "Ghế phóng viên · Đang trực tiếp",
    "spec2": "Ghế khán giả",
    "stenographer": "Thư ký toà"
  },
  "chat": {
    "waiting": [
      "Chăm chú theo dõi",
      "Câu này có vấn đề không?",
      "Đừng vội",
      "Công tố viên sắp ra chiêu rồi"
    ],
    "hot": [
      "Bấm nhanh!",
      "Có vấn đề!",
      "Hỏi thế cũng được à?",
      "Luật sư tỉnh lại đi",
      "Chính là lúc này!",
      "Hả??"
    ],
    "falseAlarm": [
      "Bấm nhanh!",
      "Có vấn đề chứ?",
      "Phản đối phản đối!"
    ],
    "sustained": [
      "Đẹp!!!",
      "Chính là cái này!",
      "Mặt công tố viên xanh lét ha ha",
      "Luật sư giỏi",
      "666",
      "Tôi đã nói mà"
    ],
    "perfect": [
      "Đúng thời điểm hoàn hảo!",
      "Tốc độ phản ứng này",
      "Thần thánh"
    ],
    "overruled": [
      "Ơ kìa…",
      "Chọn sai lý do rồi!",
      "Thẩm phán không vui rồi",
      "Đừng hô bừa"
    ],
    "missed": [
      "Câu vừa rồi nên phản đối!",
      "Cho qua mất rồi…",
      "Bồi thẩm đoàn tin rồi",
      "Tiếc quá"
    ],
    "passed": [
      "Vững",
      "Câu này không có vấn đề",
      "Giữ bình tĩnh, tốt"
    ],
    "record": [
      "Xe đẩy trống!",
      "Trong bản gốc thùng vẫn còn!",
      "Bồi thẩm đoàn thấy bản đầy đủ rồi"
    ],
    "crop": [
      "Khoan, bàn xe đâu?",
      "Chỉ phát đoạn ngắn này thôi à?"
    ]
  }
};

export const COURTROOM_TEXT = { 'zh-CN': zh, en, vi };
