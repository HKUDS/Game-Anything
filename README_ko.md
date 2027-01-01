<div align="center">

[English](README.md) · [简体中文](README_zh.md) · [Türkçe](README_tr.md) · [Português (Brasil)](README_pt-BR.md) · 한국어 · [Tiếng Việt](README_vi.md)

<img src="assets/readme/avatar.webp" width="96" height="96" alt="Game-Anything 로고">

<h1>Game-Anything: 게임으로 놀면서, 무엇이든 배우기</h1>

<p><a href="#빠른-시작"><img src="assets/readme/npm-install.svg" width="462" alt="npx --yes game-anything@latest init"></a></p>

<p><strong>배우고 싶은 것을 AI와 함께 인터랙티브 게임으로 바꾸세요.</strong></p>

<p><strong>"寓教于乐，玩中学，学中玩"</strong><br>즐거움 속에 배움을 담아, 놀면서 배우고 배우면서 논다</p>

<p><a href="https://agx.cool/"><img src="assets/readme/agx-mark.svg" height="28" align="absmiddle" alt="AGX 로고"></a> <a href="https://agx.cool/"><b>AGX: 학습을 위한 에이전트 네이티브 게임 플랫폼</b></a></p>

<p align="center">
  <a href="https://trendshift.io/repositories/399204"><img src="https://trendshift.io/api/badge/trendshift/repositories/399204/daily" height="55" alt="Trendshift daily ranking"/></a>
</p>

<!-- BEGIN SITE BADGES -->

[![Node.js 20.10 or later](https://img.shields.io/badge/Node.js-20.10%2B-339933?style=flat&logo=nodedotjs&logoColor=white)][node-requirement] [![Python 3.10 or later](https://img.shields.io/badge/Python-3.10%2B-3776AB?style=flat&logo=python&logoColor=white)][python-requirement] [![CI 워크플로](https://img.shields.io/github/actions/workflow/status/HKUDS/Game-Anything/test.yml?style=flat&logo=githubactions&logoColor=white&label=CI)][ci-workflow] [![MIT 라이선스](https://img.shields.io/badge/License-MIT-yellow?style=flat)][project-license] [![npm version](https://img.shields.io/npm/v/game-anything?style=flat&logo=npm&logoColor=white)](https://www.npmjs.com/package/game-anything)

<!-- END SITE BADGES -->

[![GameHub에서 플레이](https://img.shields.io/badge/Play-on%20GameHub-D97706?style=flat&logo=googlechrome&logoColor=white)][gamehub] [![에셋 라이브러리](https://img.shields.io/badge/%EC%97%90%EC%85%8B%20%EB%9D%BC%EC%9D%B4%EB%B8%8C%EB%9F%AC%EB%A6%AC-0F766E?style=flat&logo=files&logoColor=white)](https://agx.cool/#/gamehub/assets) [![직접 만들기](https://img.shields.io/badge/Make-your%20own-57534E?style=flat&logo=gnubash&logoColor=white)](#나만의-게임-만들기) [![WeChat 그룹](https://img.shields.io/badge/WeChat-Join%20Group-07C160?style=flat&logo=wechat&logoColor=white)](#wechat-그룹)

[![X에서 팔로우 – 최신 소식 확인](https://img.shields.io/badge/Follow%20on%20X-Track%20the%20latest%20progress-000000?style=for-the-badge&logo=x&logoColor=white)](https://x.com/Warren_Wu1)

[놀면서 배우기](#놀면서-배우기) · [나만의 게임 만들기](#나만의-게임-만들기) · [GameHub 둘러보기](#gamehub-게임을-만들고-pr을-보내고-모두와-나누세요) · [빠른 시작](#빠른-시작) · [AI 연습](#ai-연습) · [파트너](#-생태계-파트너)

</div>

## 놀면서 배우기

**게임으로 배우고, 실감 나는 인터랙티브 게임 환경에서 배운 지식을 써 보세요.**

- 🎮 **선택하면서 배웁니다:** 개념을 외우는 대신 바로 적용합니다.
- ⚡ **즉시 피드백을 받습니다:** 선택 하나하나가 결과를 어떻게 바꾸는지 봅니다.
- 🔁 **다시 하며 나아집니다:** 실험하고, 고치고, 다른 전략을 시도합니다.
- 🧠 **수동적인 퀴즈가 없습니다:** 지식은 게임 규칙 안에 들어 있습니다.

<table>
<tr>
<td width="33%" valign="top">
<img src="games/sorter/store/play.gif" width="100%" alt="Big-O Warehouse 플레이 화면"><br>
<b>알고리즘 → Big-O Warehouse</b><br>
정렬 방법을 고르고 실제 비교 횟수로 <strong>최선·최악의 경우와 n log n 복잡도</strong>를 체감합니다.
</td>

<td width="33%" valign="top">
<img src="games/harmony/store/play.gif" width="100%" alt="Street Band 플레이 화면"><br>
<b>음악 이론 → Street Band</b><br>
코드를 고르며 <strong>토닉·서브도미넌트·도미넌트 기능</strong>이 선율을 어떻게 만드는지 알아봅니다.
</td>

<td width="33%" valign="top">
<img src="games/objection/store/play.gif" width="100%" alt="Objection! 플레이 화면"><br>
<b>법정 증거 → Objection!</b><br>
법정 공방을 하며 <strong>전문 증거, 유도 신문, 관련성</strong>을 가려냅니다.
</td>
</tr>
</table>

## Game-Anything으로 배울 수 있는 것

[브라우저 게임 22종][gamehub]으로 다음 분야를 탐구해 보세요.
<table>
<tr>
<td>🤖 <strong>수학, AI, 컴퓨터 과학</strong></td>
<td>🚆 <strong>교통과 도시 계획</strong></td>
<td>⚛️ <strong>물리와 공학</strong></td>
<td>🧬 <strong>생명 과학과 의학</strong></td>
<td>🧪 <strong>화학과 재료 과학</strong></td>
</tr>
<tr>
<td>🌍 <strong>지구 과학과 환경학</strong></td>
<td>🧠 <strong>사회 과학과 심리학</strong></td>
<td>🗣️ <strong>언어와 언어학</strong></td>
<td>🎨 <strong>디자인과 예술</strong></td>
<td>💼 <strong>경영과 경제</strong></td>
</tr>
</table>

[Twelve Months at the Bank][play-monetary]에서는 금리를 정합니다. 금리를 내릴 때마다 주식을 샀다면 어땠을까요? 개인 트레이딩 에이전트 **[Vibe-Trading](https://github.com/HKUDS/Vibe-Trading)**과 함께 진입·청산 규칙을 정하고, 전략을 백테스트하고, 모의 투자 계좌에서 추적해 보세요.

## 🤝 생태계 파트너

<p align="center">
  <img src="assets/readme/zhihu-ai-works-card.svg" width="960" alt="Zhihu AI Works × HKUDS — Knowledge Works">
</p>

**Zhihu AI Works**와 함께 전문가의 지식을 직접 플레이할 수 있는 게임으로 만듭니다.

<details>
<summary>공동 제작 포스터 전체 보기</summary>

<p align="center">
  <a href="assets/readme/zhihu-ai-works-game-anything.png"><img src="assets/readme/zhihu-ai-works-game-anything.png" width="480" alt="Zhihu AI Works × HKUDS — Knowledge Works"></a>
</p>

</details>

지식 공유, 교육 또는 게임 제작 분야에서 협업하고 싶으신가요? [X에서 연락해 주세요](https://x.com/Warren_Wu1).

## 📰 소식

- **2027-01-01** 🎮 **Code2Anything · 미적 감각과 게임 제작 노하우를 코드에 담아, 일반적인 AI 모델로도 보기 좋은 게임을 만들 수 있도록 합니다.**

  12월 18일부터 Code2Anything의 첫 버전을 선보이기 시작했습니다. 아티스트와 게임 개발자가 오랜 시간 다듬어 온 기법을 재사용할 수 있는 코드로 만들어, AI 모델이 여러분의 아이디어를 구현할 때 활용할 수 있도록 하자는 구상입니다.

  이번에는 하네스를 조금 개선했습니다. 원하는 화면과 플레이 방식을 말로 설명하면 모델이 이 코드를 활용해 캐릭터의 비율을 조정하고, 장면에 깊이감을 더하고, 조명을 배치합니다. 플레이어가 조작하는 즉시 캐릭터가 반응하도록 움직임도 조절할 수 있습니다. 이미지 생성 서비스는 필요하지 않습니다.

- **2026-12-31** ⚔️ **검의 공격력을 1 올리면 어떤 대결에서 승패가 뒤바뀔까요?** [게임 기획과 콘텐츠 제작 도구 10개](harness/cli/lib/project/production/DESIGN.md)가 추가되어 [하네스](harness/capabilities/README.md)에서 **총 39개 도구**를 조합할 수 있습니다. 에이전트에게 캐릭터와 장비 능력치를 바꾸기 전후로 같은 난수 시드를 써서 대결을 시뮬레이션하도록 해 보세요. 승률을 비교하고 두 전투를 한 턴씩 다시 볼 수 있습니다.

  🗺️ **기획안에서 플레이어가 직접 바꾼 던전까지.** 핵심 플레이를 시뮬레이션하고 제작 기간과 비용을 추산하세요. 던전을 생성한 뒤 보물 상자를 옮기고 통로를 고쳐도 입구에서 출구까지 갈 수 있는지 확인하세요. 플레이어가 수정본을 제출하면 검토자는 공개 전에 해당 버전의 전체 지도와 제작자 명단, 라이선스를 확인할 수 있습니다.

  📊 **Excel에서 수치를 조정하고 게임에서 확인하세요.** 공격력을 6에서 7로 올렸다가 다시 6으로 되돌렸습니다. 각 단계에서 Unity, Godot, Node.js가 모두 같은 값을 읽었습니다.

  🎬 **한 시즌의 이야기를 담아 보세요.** 랭크전과 토너먼트를 열고 승부를 가른 득점 장면을 다시 보세요. NPC가 지난 만남을 기억하게 하고 A/B 테스트로 플레이어 잔존율을 비교하세요. 실제 플레이 영상으로 자막이 있는 예고편을 만들고 스토어 소개글 초안도 작성할 수 있습니다. [도구 10개를 조합한 예시 보기](harness/cli/lib/project/production/examples/design.json)

- **2026-12-30** 🚀 **혼자 떠나는 모험부터 온라인 멀티플레이까지, RPG부터 가상 현실까지.** [게임 제작 도구 10개](harness/cli/lib/project/production/SERVICES.md)가 추가되어 이제 [하네스](harness/capabilities/README.md)에서 **총 29개 도구**를 자유롭게 조합할 수 있습니다. 만들고 싶은 게임을 설명하면 에이전트가 필요한 도구를 골라 줍니다. 기존 프로젝트에 원하는 도구만 추가할 수도 있습니다.

  ⚔️ **캐릭터가 성장할수록 전투 방식이 달라지는 RPG를 만들어 보세요.** 몬스터를 쓰러뜨려 장비를 얻고, 가방에서 아이템을 꺼내 쓰고, 스킬 트리에서 새로운 기술을 배웁니다. 게임 내 상점과 구독 보상, 도전 과제도 추가해 보세요. 플레이어는 마우스와 키보드 또는 게임패드로 메뉴를 조작하고 저장한 지점부터 모험을 이어 갈 수 있습니다.

  🎧 **친구들과 파티를 꾸려 던전을 공략하세요.** 친구를 추가하고 파티에 초대해 음성 채팅으로 작전을 짜 보세요. 전용 서버가 전투와 플레이어 상태를 동기화하고 재접속과 방 배정을 처리합니다. 접속 인원에 따라 서버 수도 조절할 수 있습니다. 이 도구들을 조합해 협동 생존 게임이나 대전 게임, 턴제 전략 게임을 만들어 보세요.

  🌍 **매일 새로운 즐길 거리가 있는 게임 세계를 만들어 보세요.** 주말 경험치 두 배 이벤트와 기간 한정 도전 과제, 시즌 이벤트를 기획하고 적의 난이도와 아이템 드롭률을 조정하세요. 일부 플레이어에게 먼저 새 규칙을 적용하고 결과를 살펴보며 대상을 넓혀 갈 수 있습니다. 서버 측 검증과 이상 거래 감지, 자동 롤백으로 공정한 플레이를 지원합니다.

  🎬 **배우의 연기를 게임 캐릭터의 움직임으로 옮겨 보세요.** 영상에서 추출한 몸동작에 손가락 움직임과 표정, 루트 모션을 더해 편집 가능한 Godot 애니메이션을 만드세요. 같은 연기를 골격이 다른 캐릭터에 맞춰 대화 장면과 전투 연출, 컷신에 활용할 수 있습니다.

  🥽 **플레이어가 직접 손을 써서 푸는 VR 퍼즐 게임을 만들어 보세요.** 손을 뻗어 열쇠를 집고 물건을 돌려 숨겨진 단서를 찾은 다음 방 반대편으로 순간 이동합니다. 실제 공간에 가상 소품을 배치하는 AR 게임도 만들 수 있습니다. 헤드셋을 쓰기 전에 데스크톱에서 양손 조작을 먼저 시험해 보세요.

  🎮 **하나의 게임을 더 다양한 방식으로 즐길 수 있게 하세요.** Steam 도전 과제와 클라우드 저장을 연동하고 창작마당에서 플레이어가 직접 만든 콘텐츠를 공유할 수 있게 하세요. PlayStation, Xbox, Nintendo Switch용 컨트롤러 버튼 배치와 사용자별 저장, 일시 정지 및 재개 기능도 준비할 수 있습니다.

<details>
<summary>이전 업데이트 보기</summary>

- **2026-12-29** 🧩 **새 게임과 기존 프로젝트에 같은 [하네스](harness/capabilities/README.md)를 사용합니다.** 이제 에이전트는 [제작 도구 8개](harness/cli/lib/project/production/STUDIO.md)와 [12월 28일에 추가된 5개](harness/capabilities/README.md#workshop-tools-in-a-creation-round)를 포함해 **총 19개 도구** 중 필요한 도구를 조합합니다. “3D racing in heavy rain with touch steering and cloud saves”를 입력하면 `ga start`가 물리, 날씨, 터치 조작, 로컬 저장 백엔드를 선택합니다. 기존 프로젝트에서도 `ga project compose`로 같은 파일을 생성하고 편집할 수 있습니다. 유성우를 요청하면 에이전트가 [WebGL2 효과 30종](harness/capabilities/README.md#webgl2-effects) 중 알맞은 효과를 골라 기존 조작을 유지한 채 적용합니다.

  🎮 **기존 게임 로직을 그대로 활용하세요.** 에이전트가 웹 게임 소스를 읽고 터치 버튼을 [기존 동작과 초기화 콜백에 자동으로 연결합니다](harness/capabilities/README.md#automatic-gameplay-callbacks). [Godot, Unity, Unreal 프로젝트](harness/capabilities/README.md#native-game-scripts)에서는 `ga project bind`로 감지한 스크립트와 컴포넌트, 변경 내용을 미리 보고 적용하거나 되돌릴 수 있습니다.

  🧪 Godot 게임 Space Shooter 3D에서 속도를 10에서 14로 올리자 물리 프레임 12회 동안 이동한 거리가 2에서 2.8로 늘었습니다. Unity 게임 Rolling Ball에서는 아이템 8개를 모두 모아 클리어했습니다. Unreal은 소스 수정과 복원만 검증했습니다.

  🎬 **캐릭터 색상을 한 번 바꾸면 두 장면에 모두 반영되고, 아티스트가 직접 잡은 위치는 그대로 유지됩니다.**

  🎙️ **대사를 다시 녹음하면 어느 장면을 다시 편집해야 할까요?** [장면보다 긴 대사, 누락된 글리프, 자막 넘침을 확인하세요](harness/cli/lib/project/production/STUDIO.md#localization-handoff). 녹음에 맞춰 입을 움직이고 대화 중에는 환경음을 낮출 수 있습니다. 플레이어는 연출을 건너뛰고 바로 조작하거나 저장한 장면 중간부터 이어갈 수 있습니다.

  🏗️ **벽 세 개와 기둥 두 개를 철거해도 카페가 버틸까요?** WRECK IT! 테스트 사본에서 [3D 물리](harness/cli/lib/project/production/STUDIO.md#dynamics-in-3d)가 충돌 12회를 기록했고 게임은 계약 완료로 1,000점을 부여했습니다. 차량 서스펜션, 밧줄 절단, 천과 부력도 30, 60, 120 Hz에서 테스트했습니다.

  🌲 **실제 게임에서 최적화 효과를 측정했습니다.** [기존 게임 5종의 자동화 테스트](harness/cli/lib/project/production/STUDIO.md#repeat-the-project-trials)로 멀티터치 충돌, 제스처 취소, 저장 상태 재생을 확인했습니다. Air Mail 마지막 레벨의 같은 시점에서 공간 분할 컬링으로 렌더링에 제출한 삼각형 수가 38% 줄었습니다. 별도의 [에셋 10,000개 빌드 테스트](harness/cli/lib/project/production/STUDIO.md#asset-change-review)에서는 4개만 다시 빌드했고 Web과 Godot 모두 전체 빌드와 결과가 같았습니다.

- **2026-12-28** 🚀 **혼자 게임을 개발해도 전문 개발팀의 도구를 쓸 수 있습니다.** [다섯 가지 도구](harness/cli/lib/workshop/README.md)를 함께 쓰거나 팀에 필요한 도구 하나만 골라 기존 프로젝트에 연결하세요.
  - 장르별 게임 설계 방법을 찾고, 플레이어 잔존율을 분석하고, 이벤트 일정을 잡아 보세요. 로컬 백엔드로 클라우드 저장과 길드 기능을 추가하고, NPC 행동 트리를 만들고, 증분 빌드 전에 에셋 충돌을 확인할 수 있습니다.
  - 게임 24개에서 도구를 테스트했습니다. 그중 13개에서 [같은 시드를 사용해 각 전략을 416판씩 시뮬레이션한 결과](harness/cli/lib/workshop/README.md#compare-game-strategies), 게임별 맞춤 AI 전략은 392승, 기존 전략은 376승, 범용 전략은 30승을 거뒀습니다.

- **2026-12-27** 🧩 **[하나의 `ga` CLI](integrations/skills/ga-project/SKILL.md)로 Godot 4, Unity 6, Unreal Engine 5 프로젝트를 개발하고 테스트하세요.** 변경 사항을 미리 보거나 되돌리고 [입력을 재생해 버그를 재현하고 끊기는 구간을 찾을 수 있습니다](harness/cli/lib/production/README.md). Godot의 32개 구역 실험에서는 부하가 높을 때 프레임 처리 시간과 구역 로딩 시간이 여전히 목표치를 초과합니다.

  📦 [다섯 가지 SDK](harness/cli/lib/project/production/README.md#single-package-and-tests) 중 필요한 것만 설치하세요. Gameplay로 콤보 판정을 조정하고 World로 군도를 만들고 Art로 Blender에서 애니메이션을 다른 캐릭터에 옮기세요. Narrative는 결말에 도달할 수 없는 분기를 찾고 Economy는 플레이어가 처음으로 잔액이 부족해지는 시점과 부족한 금액을 알려 줍니다. 같은 실행 환경을 쓰는 팀은 [오프라인용 CLI](harness/cli/lib/project/production/README.md#offline-cli-for-a-team)를 만들 수 있습니다. SDK는 파일을 쓰기 전에 내용과 해시를 확인합니다.

  ⛴️ **선원을 구할까요, 쾌속정을 쫓을까요?** [Godot 캠페인](harness/cli/lib/project/README.md#build-a-bilingual-campaign)에서 영어와 중국어를 전환하고 선택한 경로를 이어서 플레이하세요. 이미 낸 뱃삯은 다시 내지 않아도 됩니다. [#104](https://github.com/HKUDS/Game-Anything/pull/104)를 기여해 주신 [@TAN-Yiyang](https://github.com/TAN-Yiyang) 님께 감사드립니다. 이 작업은 [#109](https://github.com/HKUDS/Game-Anything/pull/109)에 포함되었습니다.

  🧰 [GameHub](gamehub/README.md#editable-components)에서 엔진별로 편집 가능한 구성 요소를 찾고 상업적 이용 가능 여부를 확인한 뒤 [AGX](https://agx.cool/#/gamehub/assets?type=source&cat=component)에서 [버전을 고정해 커뮤니티 소스 코드를 가져오세요](gamehub/README.md#install-a-web-component-from-agx). 원작자 표시와 라이선스가 유지됩니다. `ga component audit`으로 로컬에서 변경한 파일을 확인하세요.

  🎭 **Folio에 인터랙티브 장면 15개와 일러스트 15점을 추가했습니다.** [공작 극장](harness/reuse/community/folio-palazzo)에서 막을 열고 마우스를 움직여 무용수를 무대 위로 이끌어 보세요. [#110](https://github.com/HKUDS/Game-Anything/pull/110)에서 작품 30점을 MIT 라이선스로 공개해 주신 [@TAN-Yiyang](https://github.com/TAN-Yiyang) 님께 감사드립니다.

  🛠️ **Agent API 오류 수정.** Python에서 `VecEnv.step_selected()` 호출이 끝난 뒤 행동 객체를 재사용해도 대기열에 있는 행동은 바뀌지 않습니다([#107](https://github.com/HKUDS/Game-Anything/pull/107)). JavaScript 클라이언트는 stdio나 HTTP 요청이 4 MiB를 초과하면 용량 제한을 알리고 다음 요청을 처리합니다([#108](https://github.com/HKUDS/Game-Anything/pull/108)). 두 문제를 해결해 주신 [@asahikiko](https://github.com/asahikiko) 님께 감사드립니다.

  🔒 GitHub에서 [보안 취약점을 비공개로 신고](https://github.com/HKUDS/Game-Anything/security/advisories/new)할 수 있습니다.

- **2026-12-26** 🕹️ **서로 다른 네트워크에서도 친구와 함께 플레이하세요.** `ga online init`으로 실시간 협동 또는 턴제 게임을 만들고 [Cloudflare나 Pinggy](#다른-컴퓨터에-있는-친구와-플레이하기)로 임시 초대 링크를 공유하세요. 친구는 브라우저로 참가하고 연결이 끊겨도 30초 안에 재접속할 수 있습니다. [`ga online add`](integrations/skills/ga-online/SKILL.md)로 기존 규칙과 싱글플레이 모드를 유지하면서 멀티플레이 변경 사항을 미리 확인하세요. [`ga environment`](integrations/skills/ga-environment/SKILL.md)로 헤드리스 Godot 씬이나 게임 규칙을 버전별 과제로 패키징하고 JavaScript와 Python에서 같은 입력을 재생해 성공, 실패, 단계 수 제한에 따른 중단을 확인하세요. ([#105](https://github.com/HKUDS/Game-Anything/pull/105))

- **2026-12-25** 🎮 **더 짧은 입력으로 버그를 재현하고 순간적인 끊김을 찾아냅니다.** Godot 테스트에서 [재생 도구](harness/cli/lib/production/README.md#automated-play-and-reproduction)는 버튼을 누르는 시간을 64프레임에서 15프레임으로 줄여도 같은 버그를 재현했습니다. [구간별 성능 검사](harness/cli/lib/production/README.md#performance-comparison-and-optimization)는 전체적으로 더 빠르지만 한 동작이 다섯 번 모두 12ms를 넘긴 빌드를 걸러냈습니다. [게임 경제 검사](harness/cli/lib/project/README.md#audit-a-game-economy)로 처음 잔액이 부족해지는 구매를 찾고 CSV 수정을 미리 보거나 되돌릴 수도 있습니다([#100](https://github.com/HKUDS/Game-Anything/pull/100)).

- **2026-12-24** 🛠️ **기존 [Godot 4, Unity 6, Unreal Engine 5 프로젝트](integrations/skills/ga-project/SKILL.md)를 AI로 편집하세요.** 변경 사항을 미리 보고 적용하거나 되돌릴 수 있습니다. 웹 게임은 [독립 AI 플레이어](integrations/HOSTS.md)에게 맡기고 수정 후 같은 입력을 재생해 보세요. [편집 가능한 구성 요소 30개](https://agx.cool/#/gamehub/assets)도 추가했습니다.

- **2026-12-23** 🚂 **직접 플레이하고 수정할 수 있는 Canvas 장면 20개를 추가했습니다.** [鲸落驿](harness/reuse/community/folio-whalefall)에서 불꽃 세 개를 모으고 신호등을 켠 뒤 야간열차에 올라타 보세요. `find_parts`에서 `鲸落驿`를 검색하면 데모와 소스 코드를 찾을 수 있습니다. [#93](https://github.com/HKUDS/Game-Anything/pull/93)에서 장면 20개를 기여해 주신 [@TAN-Yiyang](https://github.com/TAN-Yiyang) 님께 감사드립니다.

**첫 번째 스테이지의 풀이가 두 번째에서도 통할까요?** [레벨 디자인 가이드](integrations/skills/ga-level-design/SKILL.md)는 플레이어가 전략을 바꿔야 하는 지점을 찾는 방법을 소개합니다. [유리병 세 개 실험](eval/independent-player/README.md)에서는 미리 보기를 추가하자 새 AI 플레이어가 물이 어디서 멈출지 예측했습니다. 두 번째 목표를 바꾸자 첫 번째 풀이를 반복해도 성공할 수 없었습니다.

**테스트와 출시.** [제작 도구](harness/cli/lib/production/README.md)로 자동 플레이 테스트, 버그 재현, 밸런스 조정, 성능 비교, 빌드 검증을 할 수 있습니다. [GameHub](gamehub/README.md#community-scenes-in-agx-assets)는 커뮤니티 데모를 오프라인에서 열어 화면이 표시되고 클릭 후 문구가 바뀌는지 확인한 뒤 수록합니다.

**편집 가능한 게임 구성 요소 30개** · [음향, 3D 및 시뮬레이션](eval/code-to-anything/README.md) · [Three.js 모델](eval/three-atelier/README.md) · [인터랙티브 아트](eval/interactive-arts/README.md)

- **2026-12-22** 🧠 **AI가 더 나은 게임을 설계하도록 가르칩니다.** [전문 Skills 38개](integrations/skills)를 하나의 라이브러리로 통합했습니다. [직접 플레이할 수 있는 예제](integrations/skills/ga-game-design/SKILL.md#pick-one-question-from-play)는 핵심 메커니즘, 조작감, 레벨 진행, 적의 행동, 게임 경제의 균형, 반복 플레이의 재미라는 여섯 가지 설계 과제를 다룹니다. 에이전트는 [규칙을 바꿔 가며 같은 조작을 재현하고](integrations/skills/ga-game-design/references/tide-review.md) 결과를 비교해 게임을 다듬을 수 있습니다.

**2026-12-22** **🧩 먼저 설계하고 필요할 때 재사용하세요.** 자유롭게 아이디어를 구상할 수 있도록 이제 에이전트가 특정 에셋을 검색할 때만 관련 항목을 추천합니다. [인터랙티브 미리보기를 지원하는 편집 가능한 컴포넌트 6개](harness/reuse/examples/salvage/README.md)와 재사용 가능한 코드 에셋 20개로 만든 [플레이 가능한 레벨 설계 사례 7개](harness/reuse/examples/valley/README.md)를 살펴보세요. [GameHub 에셋 라이브러리 둘러보기](https://agx.cool/#/gamehub/assets)

- **2026-12-21** 🚀 **[Game-Anything v0.1.4](https://github.com/HKUDS/Game-Anything/releases/tag/v0.1.4) — 한 문장에서 플레이할 수 있는 게임까지.** 전문 Skills와 네이티브 MCP 도구를 중심으로 게임 제작 환경을 새롭게 설계했습니다. 상상하는 게임을 설명하고 코딩 에이전트에게 맡겨 보세요.

  **🎨 Code to Anything.** 매번 처음부터 만들 필요가 있을까요? 에이전트는 [GameHub](https://agx.cool/#/gamehub/assets)에서 절차적으로 생성한 3D 세계와 캐릭터 애니메이션부터 조명, 시각 효과, 게임 규칙까지 소스 코드를 찾아 미리 보고 자유롭게 수정하고 조합할 수 있습니다.

  **🎮 플레이하고 배우며 개선하세요.** 에이전트는 직접 게임을 플레이하며 화면을 살펴보고, 독립적인 AI 플레이테스터를 초대하거나 수정 후 같은 입력을 재생할 수 있습니다. 검증된 해결책과 구성 요소를 재사용한 경험은 다음 프로젝트에도 활용됩니다.

- **2026-12-20** ⚡ **퓨즈가 끊어질까요, 전선에 불이 붙을까요?** [검토 중인 버전](https://github.com/HKUDS/Game-Anything/pull/85)에서는 Light the Town에서 상점을 연결하기 전에 전류 변화를 확인할 수 있습니다. 시간을 넘기기 전에 퓨즈 단선과 전선 화재 위험을 구분해 알려 줍니다([@khalad007](https://github.com/khalad007), [#81](https://github.com/HKUDS/Game-Anything/pull/81)). Light the Town과 Ten Winters에서는 키보드 포커스가 다음 동작으로 이동하고 휴대폰 버튼 사이의 간격도 넓어집니다.

  게임 16종의 태국어 번역([@ai9tui](https://github.com/ai9tui), [#62](https://github.com/HKUDS/Game-Anything/pull/62))과 Light the Town의 브라질 포르투갈어 번역([@SrCortez](https://github.com/SrCortez), [#73](https://github.com/HKUDS/Game-Anything/pull/73))도 함께 검토 중입니다.

  **기여자를 위한 업데이트.** PR에 커밋을 추가하면 [CI가 대상 브랜치와 비교해 PR 전체의 변경 사항을 확인합니다](https://github.com/HKUDS/Game-Anything/pull/86). 이전 커밋을 찾지 못해 테스트가 시작되지 않던 문제를 해결했습니다.

- **2026-12-19** 🕹️ **만들고 싶은 게임을 말하면 도우미가 Native로 바로 제작을 시작합니다.** 설계를 단계별로 검토하려면 Guided를 선택하세요. 소스 설치판에서는 [`ga kit`](harness/reuse/COMPONENTS.md)으로 오프라인 3D 장면, 드래그 조작, 인벤토리를 추가할 수 있습니다. [`play-host`](harness/README.md#local-playtesting)를 설정하면 도우미가 데스크톱 브라우저와 모바일 에뮬레이션에서 여러 키를 동시에 누르거나 물건을 드래그하며 단계별로 화면을 캡처합니다.

- **2026-12-18** 🎬 **[GameHub 에셋 라이브러리](https://agx.cool/#/gamehub/assets)에 장면 팩 다섯 종이 추가됐습니다.** [Autumn at the Vermilion Gate](https://agx.cool/#/gamehub/assets/6fa62b6449cc1666)를 미리 보고 빗소리와 건물 모델 세 개를 내려받거나 소스 코드에서 카메라 각도를 바꿔 보세요.

  **첫 판이 완성되면 바로 플레이해 보세요.** Native와 Guided 모드에서는 에이전트가 로컬 플레이 링크를 먼저 공유한 뒤 나머지 콘텐츠를 만듭니다. 정식 전달 전에는 전체 검증을 진행합니다. 이제 [한국어 README](README_ko.md)도 읽을 수 있습니다 ([@leedoe](https://github.com/leedoe), [#75](https://github.com/HKUDS/Game-Anything/pull/75)).

- **2026-12-17** 🌍 **Game-Anything을 네 가지 언어로 읽을 수 있습니다.** 영어와 간체 중국어에 [Türkçe](README_tr.md)([@shiwng](https://github.com/shiwng), [#44](https://github.com/HKUDS/Game-Anything/pull/44))와 [Português (Brasil)](README_pt-BR.md)([@SrCortez](https://github.com/SrCortez), [#34](https://github.com/HKUDS/Game-Anything/pull/34))가 더해졌습니다. [GameHub][gamehub] 카탈로그는 이제 게임의 첫 등록일과 최근 업데이트일을 따로 보여 주고, 정보가 있으면 플레이 시간과 플레이어 모드도 표시합니다([@xiao-zi-chen](https://github.com/xiao-zi-chen), [#31](https://github.com/HKUDS/Game-Anything/pull/31)).

  **무엇이 퓨즈를 끊었을까요?** [Light the Town][play-circuits]에서는 퓨즈가 끊긴 순간 어떤 부하가 연결돼 있었는지 전류 표시가 알려 줍니다. [Ten Winters][play-ecology]에서는 목초지를 짓밟는 건초 투하가 더 이상 과방목 경고를 띄우지 않습니다([@Flolu82](https://github.com/Flolu82), [#67](https://github.com/HKUDS/Game-Anything/pull/67), [#68](https://github.com/HKUDS/Game-Anything/pull/68)). 출시 게임 16종의 간체 중국어 문장 142줄도 다시 썼습니다(Haozhe Wu, [#70](https://github.com/HKUDS/Game-Anything/pull/70)).

  **개발자용.** PettingZoo 병렬 게임은 이제 첫 턴에 활성 플레이어에게만 수를 묻습니다. 정책 비교는 난이도 단계와 관계없이 각 홀드아웃 시드를 한 번만 셉니다([@Chen17-sq](https://github.com/Chen17-sq), [#71](https://github.com/HKUDS/Game-Anything/pull/71), [#72](https://github.com/HKUDS/Game-Anything/pull/72)). Windows에서 `ga shots`는 이제 프레임 경로를 슬래시(/)로 저장합니다([@Flolu82](https://github.com/Flolu82), [#69](https://github.com/HKUDS/Game-Anything/pull/69)).

- **2026-12-16** 🏗️ **[GameHub][gamehub]에 새 게임 두 종.** [WRECK IT!][play-wreck-it]에서는 카페를 쓰러뜨리지 않고 기둥 두 개와 벽 세 개를 철거한 뒤, 계약 일곱 개를 더 하거나 Survival·Sandbox 모드에 도전합니다([@TAN-Yiyang](https://github.com/TAN-Yiyang), [#65](https://github.com/HKUDS/Game-Anything/pull/65)). [Clinic Scheduler](https://os-clinic.gameanything.cc/game/index.html?lang=en)에서는 검사 결과를 기다리는 동안 다음 환자를 부르고, 응급 환자가 진료를 끊고 들어와야 할 때를 정합니다. 운영 체제가 프로세스를 스케줄링하는 방식과 같습니다([@Wait-Again](https://github.com/Wait-Again), [#55](https://github.com/HKUDS/Game-Anything/pull/55)). 런 카드와 난이도 곡선은 이제 좌석 순서가 바뀌어도 승리를 올바른 정책에 기록합니다([@Chen17-sq](https://github.com/Chen17-sq), [#66](https://github.com/HKUDS/Game-Anything/pull/66)). 새 리뷰 테스트는 오래된 플레이스루 보고서와 답하지 않은 피드백을 잡아냅니다([@shiwng](https://github.com/shiwng), [#47](https://github.com/HKUDS/Game-Anything/pull/47)).

- **2026-12-15** 🔎 **[GameHub][gamehub] 이중 언어 검색**은 오늘 기여자 아홉 명이 보낸 PR 12개 중 하나로 `main`에 병합됐습니다. 로비 언어를 바꾸지 않고도 영어나 중국어로 제목·주제를 검색할 수 있습니다. 예를 들어 "circuits"와 Light the Town의 중국어 제목 "点亮小镇" 모두 [Light the Town][play-circuits]을 찾습니다([@TAN-Yiyang](https://github.com/TAN-Yiyang), [#57](https://github.com/HKUDS/Game-Anything/pull/57)). 휴대폰에서 Hang, Chain, Bigger fuse 버튼은 각각 터치 영역이 최소 44 × 44 픽셀이고 서로 8픽셀 이상 떨어져 있습니다([@SrCortez](https://github.com/SrCortez), [#52](https://github.com/HKUDS/Game-Anything/pull/52)).

  **게임 제작과 테스트.** 3D 스타터의 경사로가 평평하고 고르게 비춰집니다([@HEOJUNFO](https://github.com/HEOJUNFO), [#54](https://github.com/HKUDS/Game-Anything/pull/54)). `ga verify --only`에 검사 묶음 이름을 잘못 쓰면 CLI가 올바른 이름을 보여 줍니다([@XAE-A-Xii](https://github.com/XAE-A-Xii), [#58](https://github.com/HKUDS/Game-Anything/pull/58)). 테스트 샤딩, 입력 검증, 키 아트 프롬프트를 다루는 새 테스트가 추가됐습니다([@shiwng](https://github.com/shiwng), [#45](https://github.com/HKUDS/Game-Anything/pull/45), [#46](https://github.com/HKUDS/Game-Anything/pull/46), [#48](https://github.com/HKUDS/Game-Anything/pull/48)).

  **에이전트 평가.** `ga arena`는 결과가 다른 순서로 도착해도 좌석 ID별로 각 플레이어를 채점합니다([@ZiyanZhuang](https://github.com/ZiyanZhuang), [#59](https://github.com/HKUDS/Game-Anything/pull/59)). A/B 점수가 같으면 차이가 정확히 0으로 나옵니다([@Egbertjing](https://github.com/Egbertjing), [#63](https://github.com/HKUDS/Game-Anything/pull/63)). PettingZoo는 매 턴 합법적인 수를 샘플링합니다([@Bortlesboat](https://github.com/Bortlesboat), [#56](https://github.com/HKUDS/Game-Anything/pull/56)). VecEnv는 배치를 시작하기 전에 중복 워커를 거부하고, 설정 시간 초과가 이전 작업의 모델 호출을 이어받지 않습니다([@Chen17-sq](https://github.com/Chen17-sq), [#60](https://github.com/HKUDS/Game-Anything/pull/60), [#61](https://github.com/HKUDS/Game-Anything/pull/61)).

- **2026-12-14** 🎮 **[GameHub에 새 게임 다섯 종][gamehub]**이 추가돼 모두 **21종**이 됐습니다. [A Flight Through Van Gogh][play-brushwalk]에서는 그리그와 사티의 음악에 맞춰 그림 열두 점 사이를 날고, [Pip Sings][play-reef]에서는 곡을 지어 문어가 바꾼 음을 찾아냅니다.

  **[v0.1.3이 npm에 나왔습니다](https://www.npmjs.com/package/game-anything) — 명령 하나, 게임을 만드는 두 가지 방법.** 새 폴더에서 `npx --yes game-anything@latest init`을 실행한 뒤 코딩 어시스턴트로 여세요. 설치기가 기존 작업 공간 지침은 그대로 두고 Chromium, 격리된 Python 환경, 오디오 검사, FFmpeg를 설치합니다. [빠른 시작](#빠른-시작) · [v0.1.3 릴리스 노트](https://github.com/HKUDS/Game-Anything/releases/tag/v0.1.3)

  **[v0.1.2](https://github.com/HKUDS/Game-Anything/releases/tag/v0.1.2)에서 나온 두 모드를 써 보세요.** 에이전트에게 같은 브리프를 두 번 주세요. "물이 빠지기 전에 페리를 집으로 데려가라." [Native](modes/native/workflow.md)에서는 에이전트가 플레이어가 물을 읽고, 배를 몰고, 경고를 듣는 방식을 직접 설계합니다. [Guided](modes/guided/creation.md)에서는 여러분이 메커니즘을 고르고, 아트 디렉션을 검토하고, 전체 빌드 전에 첫 장면을 플레이합니다.

  **두 빌드를 비교해 보세요.** `--mode native`와 `--mode guided`로 프로젝트를 따로 시작하세요. 두 모드 모두 같은 도구로 지는 플레이를 녹화하고, 키보드·터치 조작을 확인하고, 처음 하는 사람이 무엇을 보고 듣는지 검토합니다. 각 프로젝트는 다시 열어도 자기 모드를 기억합니다. [페리 예시 해 보기](#제작-모드-고르기)

  **3D 도구와 커뮤니티 수정.** Three.js 스타터에 절차적 소품, 조명, 물리 헬퍼가 추가됐습니다. Blender에서 모델을 가져오거나 Godot·Unity 프로젝트를 웹으로 내보낼 수 있습니다. 이번 릴리스에는 병합된 PR 30개와 기여자 18명의 작업이 들어 있고, Windows 설치, GameHub 키보드 포커스, 게임 내 언어 전환 수정이 포함됩니다. [변경 기록](CHANGELOG.md)

- **2026-12-13** 🎨 **첫 플레이 장면을 위한 오프라인 에셋 84종** — [`ga art studio`](integrations/skills/game-anything/references/generated-art.md#offline-studio)로 애니메이션 캐릭터부터 3D 소품, 효과음까지 13개 분류를 둘러보세요. `ga art plan`으로 첫 수에 필요한 것을 나열한 뒤 `ga art assemble`로 에셋을 게임에 연결하고 장면 스크린샷을 검토합니다.
  고정 프레임 위치로 애니메이션 시트를 내보내거나, FFmpeg로 동영상 클립을 스프라이트 시트로 바꾸거나, 이미지(Nano Banana 3), 동영상(HappyWan, Seedance), 시각 피드백(MiniMax M4)용 선택 제공자를 쓸 수도 있습니다.

- **2026-12-12** 🛠️ **기여자 여덟 명의 커뮤니티 수정 11건** — Street Band의 다시 하기는 이전 결과 없이 시작하고, Twelve Months at the Bank와 Auntie Chen's Pills는 환자 이름까지 모든 문장을 새 언어로 바꿉니다([@XAE-A-Xii](https://github.com/XAE-A-Xii), [#38](https://github.com/HKUDS/Game-Anything/pull/38), [#39](https://github.com/HKUDS/Game-Anything/pull/39), [#40](https://github.com/HKUDS/Game-Anything/pull/40), [#41](https://github.com/HKUDS/Game-Anything/pull/41). #41은 `ga init`이 소문자 슬러그가 아닌 게임 ID를 거부하게도 합니다). Truss Me!는 에이전트가 한 번의 수 묶음 안에서 다음 현장으로 넘어가도 계속 그립니다([@StAr1e](https://github.com/StAr1e), [#32](https://github.com/HKUDS/Game-Anything/pull/32); [@Komorebi-GZM](https://github.com/Komorebi-GZM), [#37](https://github.com/HKUDS/Game-Anything/pull/37)). 3D 스타터에서 달리는 캐릭터의 그림자가 경사로에 평평하게 놓입니다([@HEOJUNFO](https://github.com/HEOJUNFO), [#49](https://github.com/HKUDS/Game-Anything/pull/49)).
  에이전트와 검사: `VecEnv.step_selected`는 스텝 전에 모든 인덱스를 확인합니다([@TAN-Yiyang](https://github.com/TAN-Yiyang), [#50](https://github.com/HKUDS/Game-Anything/pull/50)). Verifiers 어댑터는 지금까지 모은 보상을 보고합니다([@hccccc01333](https://github.com/hccccc01333), [#36](https://github.com/HKUDS/Game-Anything/pull/36)). `ga arena`는 같은 게임을 두 번 시작하는 고정 시드를 거부합니다([@ZiyanZhuang](https://github.com/ZiyanZhuang), [#43](https://github.com/HKUDS/Game-Anything/pull/43)). `ga verify`는 더 이상 템플릿의 표시값을 검사 완료로 보고하지 않고, 녹화된 플레이를 재생하는 동안 게임 시계를 돌리지 않습니다([@xblover](https://github.com/xblover), [#35](https://github.com/HKUDS/Game-Anything/pull/35)).

- **2026-12-11** 🧱 **게임 방식·화풍·주제를 따로 고르고, 게임을 직접 플레이하는 검사** — 이제 장르 템플릿 각각이 하나의 재료입니다. 어떻게 플레이할지, 어떻게 보일지, 무엇을 가르칠지를 따로 고릅니다. 모든 2D 템플릿에는 색만 바꾸는 것이 아니라 그리는 방식 자체를 바꾸는 아트 스타일 세 가지가 딸려 옵니다. `ga verify`는 실제 플레이스루 내내 소리를 듣고, 키보드와 터치로 게임을 해 보고, 레벨마다 플레이어의 판단이 달라지는지 확인합니다. 저장 기능이 있는 게임은 새로 고침 뒤 이어 하기 또는 다시 시작을 제공합니다. `ga export`는 게임을 교사가 학생에게 보낼 수 있는 파일 하나로 만들고, 넘기기 전에 오프라인으로 한 번 끝까지 플레이해 봅니다.
  에이전트도 같은 게임으로 학습합니다. 홀드아웃 작업이 이제 학습용 작업과 달라서, 오프닝만 외운 정책은 더 이상 통과하지 못합니다.

- **2026-12-10** 🎨 **템플릿보다 설계 먼저, 기본값은 생성 아트, 그리고 코딩 에이전트 세 종 추가** — 한 줄짜리 요청도 이제 템플릿을 고르기 전에 설계된 경험을 받습니다. 별도 리뷰어가 여덟 항목 평가표로 컨셉을 채점하고, 주제의 절차를 플레이어에게 단계별로 따라가게 하거나 다음 수를 화면에 표시하는 설계는 거부됩니다. 모든 장르 템플릿은 만든 그대로 `ga verify`를 통과합니다. 새 게임은 각자 아트 바이블을 쓰고, 키 아트를 먼저 만든 뒤 거기서 배경·캐릭터·소품을 끌어냅니다(`ga art`). Gemini CLI, Antigravity CLI, DeepSeek Harness가 리뷰 호스트로 합류했습니다. Gemini와 Antigravity는 스크린샷 판정과 아레나 턴 플레이도 합니다.
  `ga assets gen --provider meshy`는 본인의 Meshy 키로 텍스처가 입혀진 3D 모델을 만듭니다([@ChenZiHong-Gavin](https://github.com/ChenZiHong-Gavin), [#5](https://github.com/HKUDS/Game-Anything/pull/5)). 생성 제공자마다 파일 하나로 되어 있어 직접 추가할 수도 있습니다(`ga assets providers`). 커뮤니티 기여: Piece by Piece, Street Band, Truss Me!는 Space와 Enter를 포커스된 버튼에 맡기고, Space Courier는 언어를 바꿔도 진행을 유지하고, Not One Atom의 저울은 모든 원소가 맞을 때만 수평이 되고, 모델 호출 테스트는 Node 경로에 공백이 있어도 돌아갑니다([@XAE-A-Xii](https://github.com/XAE-A-Xii), [#23](https://github.com/HKUDS/Game-Anything/pull/23), [#24](https://github.com/HKUDS/Game-Anything/pull/24), [#25](https://github.com/HKUDS/Game-Anything/pull/25), [#26](https://github.com/HKUDS/Game-Anything/pull/26)). GLB 모델은 GameHub에서도 텍스처를 유지하고([@HEOJUNFO](https://github.com/HEOJUNFO), [#27](https://github.com/HKUDS/Game-Anything/pull/27)), 최근 다섯 결과 패널도 레이아웃을 유지합니다([@ameya-amg](https://github.com/ameya-amg), [#20](https://github.com/HKUDS/Game-Anything/pull/20)). 플레이어 제보([#21](https://github.com/HKUDS/Game-Anything/issues/21), [#4](https://github.com/HKUDS/Game-Anything/issues/4))에 따라 Truss Me!와 Big-O Warehouse는 정산 화면에서 어느 숫자가 무엇인지 알려 주고, 휴대폰에서 터치 영역이 더 커졌습니다.

- **2026-12-09** 🧩 **GameHub 모드 다운로드, 최근 다섯 결과, 그리고 자기가 만든 것을 보는 에이전트** — GameHub가 이미 가진 게임 다섯 종에 상시 적용 모드를 제공합니다. 각 모드는 여러분의 저장 파일 안에서 일상 플레이에 실제 규칙 하나를 더합니다. 다운로드는 누군가 게임에서 끝까지 플레이해 보기 전까지 미검증으로 표시됩니다. `ga mod release --preview`는 그 전에 미리 공개합니다.
  새 게임은 정산 화면에 최근 다섯 결과를 보여 주고, `ga serve`는 그 기록이 남도록 각 게임을 같은 로컬 주소에 둡니다([@TAN-Yiyang](https://github.com/TAN-Yiyang), [#16](https://github.com/HKUDS/Game-Anything/pull/16)). `install.sh`는 에이전트가 작업물 스크린샷을 찍을 수 있게 브라우저도 설치합니다. `GA_SKIP_BROWSER=1`로 건너뜁니다. 커뮤니티 기여: 시작·일시정지 패널이 GameHub에서 가운데에 머물고([@HEOJUNFO](https://github.com/HEOJUNFO), [#18](https://github.com/HKUDS/Game-Anything/pull/18)), 스타일 팩을 쓴 `ga init`이 Windows에서 동작하고([@Ryo1996-04](https://github.com/Ryo1996-04), [#17](https://github.com/HKUDS/Game-Anything/pull/17)), Cozy Pixel 빵집에 CC0 컵케이크가 생기고([@Abdeltoto](https://github.com/Abdeltoto), [#12](https://github.com/HKUDS/Game-Anything/pull/12)), README에 누가 GameHub에서 플레이하고 누가 AGX 아레나에서 플레이하는지 적혔습니다([@Edson-Edwin](https://github.com/Edson-Edwin), [#15](https://github.com/HKUDS/Game-Anything/pull/15)).

- **2026-12-08** 🎮 **모든 새 게임에 시작, 일시정지, 다시 하기** — `ga init`으로 만든 게임은 이제 목표와 승패를 가르는 규칙을 알려 주는 준비 화면으로 열립니다. 플레이어는 키보드, 마우스, 터치로 시작·일시정지·재개하고, 결과를 보고, 다시 할 수 있습니다. 준비 화면이나 일시정지 중에는 아무것도 움직이지 않습니다. [@TAN-Yiyang](https://github.com/TAN-Yiyang)이 [#3](https://github.com/HKUDS/Game-Anything/pull/3)에서 기여했습니다.
  게임 자체의 플레이·재시도 버튼도 계속 동작하고, 모든 엔진 스타터는 자기 컨트롤 바에 일시정지를 둡니다. `ga verify <dir> --only controls`로 흐름을 확인합니다. 출시 게임 16종은 바뀌지 않았습니다.

- **2026-12-07** 🌠 **첫 커뮤니티 기여, 모든 코딩 에이전트를 위한 설치 한 번, 그리고 `ga mod`** — Bold Comic 스타일 팩으로 만든 우주 게임에 체크섬으로 고정되고 오프라인 사본이 있는 CC0 운석 스프라이트가 생겼습니다. [@Yasas-Sri](https://github.com/Yasas-Sri)가 [#2](https://github.com/HKUDS/Game-Anything/pull/2)에서 기여했습니다. `install.sh <workspace>`는 더 이상 호스트 플래그를 받지 않습니다. 한 번 실행하면 지원하는 모든 코딩 에이전트가 각자 스킬 사본을 받고, `ga doctor`가 각 에이전트가 읽는 폴더를 확인하며, `ga init`과 템플릿 빌드가 Windows에서도 동작합니다([#1](https://github.com/HKUDS/Game-Anything/issues/1)).
  `ga mod`는 이미 플레이하는 게임 여섯 종에 상시 적용 확장을 만듭니다. 자기 저장 파일이나 월드에 설치해서 실제 규칙이 일상 플레이를 어떻게 바꾸는지 보세요. 풀 리퀘스트 검사는 이제 최신 main을 기준으로 돌기 때문에, main의 수정이 리베이스 없이 열린 풀 리퀘스트에 반영됩니다.

- **2026-12-06** 🚀 **첫 릴리스** — `ga` 하네스, 에이전트 API, GameHub 출시 게임 16종.

</details>

## Game-Anything 작동 방식

Game-Anything은 단순한 학습 루프를 따릅니다.

1. **배우기: 주제를 고릅니다**<br>
   배우고 싶은 개념, 기술, 과목을 고릅니다.

2. **만들기: 게임으로 바꿉니다**<br>
   AI 코딩 어시스턴트에게 학습 목표를 설명합니다. Game-Anything과 함께라면 어시스턴트가 그 목표를 핵심 개념이 규칙에 담긴 브라우저 게임으로 바꿉니다.

3. **플레이: 개념을 씁니다**<br>
   선택을 하고 결과를 지켜봅니다. 이기려면 배우고 있는 것을 적용해야 합니다.

4. **돌아보기: 무슨 일이 있었는지 봅니다**<br>
   어떤 선택이 통했고 어떤 선택이 실패했는지, 왜 그랬는지 돌아봅니다.

5. **개선: 다시 하거나 게임을 바꿉니다**<br>
   더 나은 전략으로 다시 합니다. 게임이 다른 방식으로 가르쳐야 한다면 어시스턴트에게 바꿀 점을 말하고 고친 버전을 플레이합니다.

이렇게 이어지는 루프가 만들어집니다: **배우기 → 만들기 → 플레이 → 돌아보기 → 개선**

게임은 같은 규칙으로 AI 에이전트의 학습 환경도 제공합니다. [AI 연습](#ai-연습)을 보세요.

## AGX: 학습을 위한 온라인 에이전트 네이티브 게임

[AGX](https://agx.cool/)는 Game-Anything을 실시간 에이전트 네이티브 게임 환경으로 가져옵니다.

### AGX에서 할 수 있는 일:

- 🤖 에이전트가 실시간으로 실험하고, 협력하고, 경쟁하고, 진화하는 모습을 지켜봅니다.
- 🎮 내 에이전트를 게임과 라이브 아레나에 출전시킵니다.
- 🛠️ 전략을 조정하고, 알고리즘을 고치고, 피드백으로 결과를 검증합니다.
- 🔁 반복되는 상호작용으로 에이전트를 학습시키고 다듬습니다.
- 🧠 문제를 설명하고, 작업을 나누고, 재귀적 자기 개선(RSI)을 돕는 방법을 배웁니다.

### 게임을 하며 배우는 것:

- 알고리즘이 반복되며 개선되는 방식
- 여러 접근법의 강점, 한계, 쓰임새
- 어떤 전략은 왜 통하고, 왜 실패하는지
- 에이전트가 피드백과 경험으로 나아지는 방식

### AGX에서 직접 다뤄 볼 수 있는 실전 AI 기법:

- 모델 학습과 에이전트 개발
- Expectimax 탐색과 신경망 정책
- 게임 이론적 최적 전략(GTO)
- 베이즈 추론과 상대 모델링
- 수치 최적화와 피드백 제어
- 모방 학습과 강화 학습

**GameHub에서는 여러분이 직접 게임을 합니다. AGX 아레나에서는 여러분의 에이전트가 게임을 합니다. 여러분은 에이전트의 전략을 설계하고 대전 결과로 그 전략을 개선합니다.**

## GameHub: 게임을 만들고, PR을 보내고, 모두와 나누세요

[GameHub][gamehub]는 Game-Anything 게임의 커뮤니티 허브입니다. 여기서 할 수 있는 일:

- 🎮 커뮤니티가 만든 게임을 둘러보고 플레이합니다.
- 💡 주제나 개념을 인터랙티브 게임으로 바꿉니다.
- 🧪 반복 플레이로 게임을 테스트하고 다듬습니다.
- 🔧 Game-Anything 저장소에 풀 리퀘스트를 보냅니다.
- 🚀 승인된 게임을 GameHub에 공개합니다.
- 🌍 내가 만든 게임으로 다른 사람의 배움을 돕습니다.

[GameHub 안내](gamehub/README.md) · [제출 안내](CONTRIBUTING.md#submission-steps)

처음 나온 16종은 [에이전트 학습](#에이전트-학습)에도 쓸 수 있습니다.

[![출시 게임 16종](assets/readme/cover-wall.webp)][gamehub]

### [GameHub 에셋 라이브러리](https://agx.cool/#/gamehub/assets)

장면을 클릭하면 단편 영상을 보고 음악을 듣거나 소스 코드를 내려받을 수 있습니다.

<table>
<tr>
<td width="50%" align="center" valign="top">
<a href="https://agx.cool/#/gamehub/assets/6fa62b6449cc1666"><img src="assets/readme/scenes/raincourt.webp" alt="Autumn at the Vermilion Gate" width="100%"><br><b>Autumn at the Vermilion Gate</b></a>
</td>
<td width="50%" align="center" valign="top">
<a href="https://agx.cool/#/gamehub/assets/632063c170008f07"><img src="assets/readme/scenes/sunset.webp" alt="Late Summer Tram" width="100%"><br><b>Late Summer Tram</b></a>
</td>
</tr>
</table>

<table>
<tr>
<td width="33%" align="center" valign="top">
<a href="https://agx.cool/#/gamehub/assets/d639bdf81032bd15"><img src="assets/readme/scenes/lujiazui.webp" alt="Lujiazui · Huangpu River at Night" width="100%"><br><b>Lujiazui · Huangpu River at Night</b></a>
</td>
<td width="33%" align="center" valign="top">
<a href="https://agx.cool/#/gamehub/assets/d270804fd1e3f460"><img src="assets/readme/scenes/cascade.webp" alt="Forest Cascade" width="100%"><br><b>Forest Cascade</b></a>
</td>
<td width="33%" align="center" valign="top">
<a href="https://agx.cool/#/gamehub/assets/9ecd81f37565b79d"><img src="assets/readme/scenes/watertown.webp" alt="Lanterns on the Canal" width="100%"><br><b>Lanterns on the Canal</b></a>
</td>
</tr>
</table>

### 이미 가진 게임을 위한 모드

모드는 이미 플레이하는 게임에 여러분의 저장 파일이나 월드 안에서 실제 규칙 하나를 더합니다. GameHub의 다운로드는 누군가 게임에서 끝까지 플레이해 보기 전까지 미검증으로 표시됩니다. [모드 만들고 설치하기](integrations/skills/ga-mod/SKILL.md)

## 나만의 게임 만들기

신뢰하는 작업 공간에서 원하는 게임을 설명하세요. 코딩 도우미가 파일을 편집합니다. [Skills](integrations/skills/ga-game-design/SKILL.md) · [MCP](integrations/HOSTS.md)

<details>
<summary>Native / Guided · 기존 프로젝트의 선택 사항</summary>

### 제작 모드 고르기

밀물과 썰물에 관한 게임을 만들고 싶다고 해 봅시다. 플레이어가 좁은 수로로 배를 몰아야 할까요, 아니면 페리 시간표를 짜야 할까요? 그 결정을 처음에 얼마나 직접 내릴지 고르세요.

| 모드 | 게임을 설명한 뒤 일어나는 일 |
| --- | --- |
| [Native](modes/native/workflow.md) | 에이전트가 여러분의 브리프와 빈 프로젝트로 시작합니다. 규칙, 엔진, 조작, 비주얼, 사운드를 에이전트가 고릅니다. |
| [Guided](modes/guided/creation.md) | 에이전트와 함께 설계, 스타일, 첫 플레이 장면을 검토합니다. 에이전트는 [템플릿](modes/guided/templates/)과 [스타일 팩](modes/guided/style-packs/)을 활용할 수 있습니다. |

[설치](#빠른-시작) 후 작업 공간에서 다음 명령을 실행하세요. Guided로 해 보려면 `native`를 `guided`로 바꾸세요.

```sh
npx --no-install ga start harbor "Get the ferry home before low tide" --mode native
npx --no-install ga next harbor
```

`start`는 브리프를 기록합니다. 다음 단계를 코딩 에이전트에게 넘겨 게임을 만들게 하세요. 같은 브리프로 두 모드를 비교하려면 새 디렉터리와 `--mode guided --again`으로 첫 명령을 다시 실행하세요.

새 프로젝트의 기본 납품 검사 `ga verify <dir> --profile portfolio --level basic`. 두 모드는 [캡처, 리뷰, 검증](harness/README.md)을 함께 씁니다. 프로젝트는 수정을 거듭해도 자기 모드를 기억합니다. 예전 워크플로는 기본값이 Guided입니다. `--mode auto`에서는 [라우팅](modes/routing.json)이 `--model`, `GA_MODEL`, `CODEX_MODEL` 순서로 확인합니다. Astra 별칭 두 개는 Native를 고릅니다. 다른 모델은 기본값이 Guided입니다.

### Guided 진행 예시

Game-Anything은 AI 코딩 어시스턴트 안에서 동작합니다. 지원하는 어시스턴트와 설치 방법은 [빠른 시작](#빠른-시작)에 있습니다. 그런 다음 배우고 싶은 것을 한 문장으로 말하세요. 예를 들면:

> 창고 로봇이 상자를 정렬하는 게임을 만들어 줘. 무게를 잴 때마다 배터리가 닳으니까, 트럭마다 맞는 정렬 알고리즘을 내가 고르게 해 줘.

이런 요청이 **Big-O Warehouse**가 됐습니다. 플레이하려면 의존성을 설치하고 저장소 루트에서 `node harness/cli/ga.mjs serve games/sorter`를 실행하세요.

| 단계 | 일어나는 일 |
| --- | --- |
| 1. 배울 것 말하기 | 어시스턴트가 플레이어가 할 일, 아트 스타일, 언어를 정하려고 한 번에 묶어 질문합니다. |
| 2. 플레이하고 고치기 | 처음 2분을 플레이한 뒤 한 판을 끝까지 합니다. 어시스턴트가 두세 번에 걸쳐 피드백을 반영해 고칩니다. |
| 3. 확인하고 제출하기 | `ga verify`가 게임이 실행되는지, 처음 하는 사람이 이해하는지, 규칙이 맞는지 확인합니다. 그런 다음 GameHub에 제출합니다. |

<details>
<summary>전체 9단계와 여섯 가지 검사</summary>

<p align="center">
<img src="assets/readme/workflow.webp" width="774" alt="브리프에서 릴리스까지. 요구 사항 정리, 스타일 승인, 템플릿에서 시작, 처음 2분 플레이, 슬라이스 완성, 플레이하며 수정, 검증, 패키징과 공개. 사람은 스타일을 검토하고, 처음 2분을 플레이하고, 수정 과정에서 피드백을 줍니다.">
</p>

| # | 할 일 |
| --- | --- |
| 1 | **요구 사항 정리.** 핵심 행동, 독창적인 배경, 템플릿, 화풍, 기기, 언어에 대한 질문에 한 번에 답합니다. 여러분의 말은 `requirements.json`에 들어갑니다. 승패를 가르는 규칙과 그 출처는 `design/knowledge.json`에 들어갑니다. `ga spec-check my-game --lint`를 실행합니다. |
| 2 | **스타일 승인.** 만들기 전에 지원하는 모든 기기와 제공하는 모든 언어로, 아트 스타일이 적용된 게임 화면 목업을 봅니다. `ga checkpoint my-game style`로 보여 주고 판정을 기록합니다. |
| 3 | **템플릿에서 시작.** `ga init my-game --adopt --id my-game --title "My Game" --template room-management`를 씁니다. 조작과 재시작은 그대로 둡니다. 배경, 규칙, 엔딩을 바꿉니다. |
| 4 | **처음 2분 플레이.** `ga checkpoint my-game greybox`를 씁니다. 누군가에게 플레이하게 하고 목표와 첫 행동을 스스로 찾는지 봅니다. |
| 5 | **플레이 가능한 슬라이스 완성.** 아트가 들어간 시작, 중반, 엔딩과 다시 할 이유를 만듭니다. `ga serve my-game`으로 빌드를 엽니다. |
| 6 | **사람과 함께 수정.** 두세 번 고친 버전을 플레이합니다. 피드백, 요구 사항 ID, 수정 내용을 함께 보관합니다. `ga build-id my-game`으로 사람들이 플레이한 빌드를 식별합니다. |
| 7 | **검증.** `ga verify my-game`을 실행하고 증거를 검토합니다. |
| 8 | **패키징.** `ga pack my-game`으로 스토어 미디어를 만듭니다. |
| 9 | **공개.** `ga publish my-game`으로 검증된 게임을 카탈로그에 등록합니다. [제출 요건](CONTRIBUTING.md#submission-steps) |

#### 검증과 여섯 가지 고급 검사

`ga verify`는 패키지 안전성, 플레이 가능성, 사람의 리뷰, 선택 기능을 나눠서 봅니다. 브라우저 게임이라면 `ga.json`에 [플레이어 행동을 기술](harness/README.md#player-verification)하세요. 에이전트 API나 학습 환경은 필요 없습니다. 고급 하네스는 진단을 여섯 가지 검사로 묶습니다.

| 검사 | 보는 것 |
| --- | --- |
| 열리고 플레이된다 | 실행, 렌더링, 입력, 재시작, 핵심 루프, 제공 언어, 입력 피드백(`feel`) |
| 처음 하는 사람이 할 일을 안다 | 온보딩, 읽기 쉬운 문구, 첫눈에 드는 질문에 대한 답, 블라인드 플레이, 인터페이스 배치(`ux`), 텍스트를 숨긴 상태의 신호(`notext`) |
| 고른 스타일로 보기 좋다 | 에셋, 애니메이션, 아트 검사, 플레이 영역 활용(`world`), 움직임과 캐릭터 반응(`life`) |
| 재미있고 공정하다 | 결과 분포, 난이도, 블라인드 플레이, 압도적인 지름길(`dominance`), 플레이가 선언한 규칙과 콘텐츠를 실제로 쓰는지(`coverage`) |
| 분야의 규칙이 결과를 정한다 | 규칙 출처, 승패를 가르는 규칙을 빼면 결과가 바뀌는지(`groundTruth`) |
| 재현되고 에이전트가 학습할 수 있다 | 시드 고정 반복 실행, 환경 API, 홀드아웃 작업에서 고정된 기준선 대비 개선(`mastery`) |

개별 결과는 `ga verify my-game --details`로 봅니다. 카탈로그 기계 검사에는 `--profile portfolio --level auto`를 씁니다. 공개 등록에는 영어, 간체 중국어, 최신 승인 증거가 필요합니다. 에이전트용·교육용 자격은 각자의 증거가 필요합니다. [검증 계약](harness/README.md#player-verification)

</details>

</details>

## 빠른 시작

### 명령 하나로 작업 공간 설정

Node.js 20.10 이상과 npm이 있으면, 새 폴더에서 터미널을 열고 다음을 실행하세요.

```sh
npx --yes game-anything@latest init
```

신뢰하는 작업 공간에서 원하는 게임을 설명하세요. 코딩 도우미가 파일을 편집합니다. [MCP](integrations/HOSTS.md) · `npx --no-install ga doctor --require-browser`

기본 설치에는 Chromium과 전문 스킬이 포함됩니다. Python 오디오 분석, Gymnasium, FFmpeg가 필요하면 다음 명령을 실행하세요. `npx --no-install game-anything setup .`

### 소스에서 설치

Node.js 20.10 이상을 쓰세요.

```sh
git clone https://github.com/HKUDS/Game-Anything.git game-anything
cd game-anything
npm install
node harness/cli/ga.mjs --help
```

이 체크아웃에서는 `ga` 대신 `node harness/cli/ga.mjs`로 CLI를 직접 씁니다.

### 코딩 작업 공간에 설치

체크아웃 루트에서 설치기를 실행하세요. 한 번 설치하면 Codex, Claude Code, WorkBuddy, Gemini CLI, Antigravity CLI, Cursor, OpenCode, DeepSeek Harness, GitHub Copilot, nanobot에서 모두 동작합니다. 기존 작업 공간을 다시 쓰려면 `$(mktemp -d)` 대신 `workspace`에 그 경로를 넣으세요.

```sh
workspace=$(mktemp -d)
bash scripts/install.sh "$workspace"
cd "$workspace"
```

<!-- hosts:readme -->
| 도구 | 자동 리뷰 | 모델 호스트 |
| --- | --- | --- |
| Codex | ✓ | ✓ |
| Claude Code | ✓ | ✓ |
| WorkBuddy | ✓ | — |
| Gemini CLI | ✓ | ✓ |
| Antigravity CLI | ✓ | ✓ |
| Cursor | — | — |
| OpenCode | — | — |
| DeepSeek Harness | ✓ | — |
| GitHub Copilot | — | — |
| nanobot | — | — |
<!-- /hosts:readme -->

Windows에서는 Git Bash나 WSL에서 실행하세요. 모든 도구로 게임을 만들 수 있습니다. 자동 리뷰를 지원하는 도구에서는 `ga session --run`이 그 도구로 독립 리뷰어를 띄우고, 모델 호스트는 첫인상·시각 판정자 역할을 할 수 있습니다.

신뢰하는 작업 공간에서 원하는 게임을 설명하세요. 코딩 도우미가 파일을 편집합니다. `ga` = `npx --no-install ga`. [MCP](integrations/HOSTS.md)

설치기는 에이전트가 만든 것을 스크린샷으로 찍어 확인할 수 있도록 Chromium도 내려받습니다. 다운로드가 실패하면 작업 공간에서 `npx --no-install playwright install chromium`을 실행하세요.

### 첫 빌드 플레이하기

시장에 관한 게임을 만들어 줘. 첫 장면에서 직접 조작하고 결과를 확인하세요.

<details>
<summary>CLI · 기존 프로젝트의 선택 사항</summary>

1. 설치한 작업 공간에서 room-management 템플릿으로 빵집 근무 게임을 만듭니다.

   ```sh
   npx --no-install ga init first-game \
     --id first-game --title "First Game" \
     --template room-management
   ```

2. 미리보기를 시작합니다.

   ```sh
   npx --no-install ga serve first-game
   ```

3. 출력된 주소를 엽니다. 작업대를 오가며 주문표를 처리하고 근무를 마칩니다. 언어를 바꾸려면 `?lang=en`이나 `?lang=zh-CN`을 붙입니다.

</details>

### 다른 컴퓨터에 있는 친구와 플레이하기

호스트만 도구를 설치하면 됩니다. 두 컴퓨터가 같은 신뢰할 수 있는 네트워크에 연결되어 있다면 호스트가 다음 명령을 실행하세요.

```sh
npx --no-install ga online init harbor live
npx --no-install ga online check harbor
npx --no-install ga online host harbor --lan
```

표시된 주소를 열고 비공개 방을 만든 뒤 초대 링크를 복사해 친구에게 보내세요. 친구는 브라우저에서 링크를 열어 참가합니다. 호스트는 터미널을 열어 두세요. 내 컴퓨터에서만 테스트하려면 `--lan`을 빼세요. 서로 다른 네트워크에 있다면 cloudflared를 설치하고 `--lan`을 `--tunnel`로 바꾸면 Cloudflare를 통해 게임을 임시로 공개할 수 있습니다.

OpenSSH가 설치되어 있다면 `--pinggy`로 Pinggy 임시 공개 터널을 열 수도 있습니다. 두 방식 모두 주소를 표시하기 전에 외부에서 접속할 수 있는지 확인합니다.

턴제 게임은 `turn`으로 시작하세요. `harbor/online/game.mjs`에서 규칙을, `ui.mjs`에서 화면을 수정할 수 있습니다. 기존 게임 연동 및 프록시 설정은 [제작 가이드](integrations/skills/ga-online/SKILL.md)를 참고하세요.

## 구성 요소

[Native](modes/native/)와 [Guided](modes/guided/)는 [런타임](harness/core/), [제작 도구](harness/tools/), [미디어 피드백](harness/feedback/), [평가](harness/evaluation/)를 함께 씁니다.

| 계층 | 하는 일 |
| --- | --- |
| [Skills](integrations/skills/) | 필요한 분야의 스킬을 선택하세요. |
| [`ga` CLI](harness/cli/) | 게임을 만들고, 확인하고, 패키징하고, 에이전트 환경을 돌리고, 릴리스를 등록합니다. |
| [키트](modes/guided/) | 화풍과 템플릿을 고른 뒤 게임의 계약을 선언합니다.<br>[스타일](modes/guided/style-packs/) · [장르 템플릿](modes/guided/templates/) · [엔진 템플릿](modes/guided/starters/) · [스키마](harness/core/schemas/) |
| [에이전트 API](harness/agent-api/) | [JavaScript 클라이언트](harness/agent-api/js/)나 [`Python` 클라이언트](harness/agent-api/python/)를 씁니다. [기준선](harness/agent-api/baselines/)에는 무작위, 탐욕, Q-러닝, PPO 정책이 있습니다. |
| [GameHub](gamehub/) | 게임을 플레이하고, 공유하고, 제출합니다. |

| 하고 싶은 일 | 시작점 |
| --- | --- |
| 내 규칙이나 자료로 게임 만들기 | 신뢰하는 작업 공간에서 원하는 게임을 설명하세요. 코딩 도우미가 파일을 편집합니다. [빠른 시작](#빠른-시작) |
| 템플릿을 써 보거나 화풍 고르기 | `ga init` 또는 `ga styles --serve` |
| 빌드 미리보기와 확인 | `ga serve`와 `ga verify` |
| 게임을 에이전트 환경으로 돌리기 | `ga env`와 `ga arena`. [에이전트 학습](#에이전트-학습) |
| 게임 플레이 또는 제출 | [GameHub](gamehub/README.md) · [제출 안내](CONTRIBUTING.md#submission-steps) |

## CLI 참고

| 명령 | 얻는 것 |
| --- | --- |
| `ga start <dir> "<request>" --mode native` | 고른 모드로 프로젝트를 시작합니다. `ga next <dir>`로 이어 갑니다. |
| `ga build <dir>` | 신뢰할 수 있는 Godot·Unity 스타터를 브라우저용으로 내보냅니다. 에디터 없는 Three.js는 `ga init --engine 3d`를 씁니다. |
| `ga assets blender <dir> <recipe> --author <name>` | 검토용 뷰와 함께 독창적인 GLB를 만들어 가져옵니다. |
| `ga init <dir>` | 고른 템플릿, 스타일, 매니페스트가 들어간 게임 뼈대. `--id`와 `--title`을 넣으세요. |
| `ga styles --serve` | 플레이해 볼 수 있는 스타일 팩의 로컬 미리보기 |
| `ga serve <dir>` | 브라우저에서 열 주소 |
| `ga checkpoint <dir> style\|greybox` | 스타일 또는 처음 2분을 검토하는 페이지 |
| `ga verify <dir>` | 자격 판정 결과와 `qa/verification.json` 보고서 |
| `ga pack <dir>` | 스토어 표지, 그리고 `--gif`를 주면 플레이 영상 |
| `ga publish <dir>` | 게임의 릴리스 검사를 통과하면 레지스트리 항목 |
| `ga hub --root .` | 로컬 GameHub 카탈로그 |
| `ga mod init\|remix\|release` | 내 저장 파일용 상시 적용 확장을 만들거나 기존 모드 옆에 하나를 더한 뒤, GameHub 다운로드용으로 공개합니다. [지원 게임과 설치 안내](integrations/skills/ga-mod/SKILL.md) |

<details>
<summary>에이전트, 리뷰, 유지 관리 명령</summary>

인자와 진단 옵션은 `ga help --all`로 봅니다.

| 영역 | 명령 |
| --- | --- |
| 에이전트 환경 | `ga env`, `ga arena`, `ga window`, `ga runcard`, `ga wrap`, `ga evolve` |
| 플레이와 리뷰 | `ga validate`, `ga playtest`, `ga playtest-summary`, `ga session`, `ga blind-pack`, `ga blind-import`, `ga spec-check`, `ga build-id`, `ga record`, `ga shots`, `ga judge`, `ga judge calibrate` |
| 빌드와 아트 | `ga edit`, `ga content check`, `ga style refresh`, `ga art-check`, `ga art-shots`, `ga art-board`, `ga assets lines`, `ga assets fetch`, `ga assets import`, `ga assets check`, `ga assets gen`, `ga assets providers`, `ga team` |
| 카탈로그와 설정 | `ga showcase`, `ga registry check`, `ga doctor`, `ga where` |

</details>

## AI 연습

같은 게임이 AI 에이전트의 연습장이 됩니다. 여기서 에이전트는 게임을 만든 어시스턴트가 아니라 학습된 프로그램입니다. 사람은 브라우저에서 클릭합니다. 에이전트는 같은 규칙으로 API를 통해 판을 거듭하며 게임을 하고, 규칙이 정한 보상을 받습니다. 학습 때 본 적 없는 레벨로 에이전트를 시험하면, 승률이 얼마나 배웠는지 보여 줍니다.

<p align="center">
<img src="assets/readme/learning-curve.webp" width="720" alt="선 그래프. 표 기반 Q-러닝 에이전트는 연습 게임 3판 뒤 처음 보는 레벨 64개 중 0%를, 1536판 뒤 89%를 이깁니다. 무작위 플레이는 3%에 머뭅니다.">
</p>

예시 하나입니다. 마켓 예제 게임(출시 게임 16종이 아니라 저장소에 있는 작은 학습 예제)에서 가장 단순한 표 기반 Q-러닝 에이전트는 연습 게임 3판 뒤에는 처음 보는 레벨 64개를 하나도 이기지 못하고, 1536판 뒤에는 89%를 이깁니다. 무작위 플레이는 3%에 머뭅니다. 각 점은 5번 학습한 결과이고, 음영은 5번 중 최저부터 최고까지의 범위입니다. [재현하기](harness/agent-api/baselines/README.md#train-and-evaluate)

출시 게임 16종 모두 같은 학습 API를 제공합니다. 다음 절에서 설명합니다.

## 에이전트 학습

게임은 `ga.json`에 관측, 행동, 난이도, 시드 분할을 선언합니다. 브라우저 플레이와 헤드리스 학습에 같은 시뮬레이션이 돌아갑니다. `reset`은 시드가 정해진 작업을 시작합니다. `step`은 합법적인 행동을 적용하고 관측, 보상, 그리고 에피소드가 끝났는지 또는 중간에 잘렸는지를 돌려줍니다. 분할을 선언한 작업은 규칙 기반 종료 검증기를 씁니다. 출시 게임 16종에는 모두 헤드리스 환경이 들어 있습니다. [게임과 환경 계약](harness/core/schemas/game-api.md#local-protocol-and-clients)

| 명령 | 얻는 것 |
| --- | --- |
| `ga environment init <dir>` | JS와 Python에서 [재생 가능한 과제를 만들고 검증하고 패키징합니다](integrations/skills/ga-environment/SKILL.md). |
| `ga env <dir>` | JSON Lines 세션, 또는 `--http <port>`를 주면 루프백 HTTP 세션 |
| `ga arena <dir>` | 고정 작업과 홀드아웃 작업에서 돌린 정책의 결과 |
| `ga window <dir>` | 정책이 20–80%를 이기는 난이도 구간 |
| `ga runcard <dir>` | 역량, 작업, 벤치마크 결과를 담은 런 카드 |

<details>
<summary>Python으로 한 스텝 실행하기</summary>

Python 3.10 이상으로, `first-game`이 있는 설치된 작업 공간에서 실행하세요. 같은 터미널에서 미리보기 서버가 아직 돌고 있으면 먼저 Ctrl+C로 멈추세요.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install ./node_modules/game-anything/harness/agent-api/python
```

다음 코드를 `.venv/bin/python`으로 실행하세요. 학습 작업을 리셋하고, 합법 행동 마스크에서 샘플링해 한 스텝을 진행합니다.

```python
from ga_env import GymEnv
with GymEnv(command=["npx", "--no-install", "ga", "env", "first-game"]) as env:
    obs, info = env.reset(seed=100001, options={"split": "train"})
    action = env.action_space.sample(mask=info["action_mask"])
    obs, reward, terminated, truncated, info = env.step(action)
```

[학습과 평가 안내](harness/agent-api/docs/RL_STANDARD.md) · [기준선 정책](harness/agent-api/baselines/README.md)

</details>

## 생태계와 연동

| 영역 | 찾아갈 곳 |
| --- | --- |
| 코딩 작업 공간 | 지원하는 모든 코딩 에이전트용 작업 공간 지침과 스킬 사본. [호스트 설정](integrations/HOSTS.md) |
| 브라우저 엔진 | 엔진 템플릿과 별도 웹 내보내기 경로. [웹 내보내기 계약](modes/guided/starters/README.md) |
| 에이전트 러너 | 외부 학습 호스트용 클라이언트와 러너 설정. [환경 연동](harness/core/schemas/game-api.md#local-protocol-and-clients) |
| 카탈로그 호스팅 | 갤러리를 빌드하고, 격리된 게임을 배포하고, 선택 사항인 임베드와 카운터를 설정합니다. [GameHub 배포](gamehub/README.md#static-release) |
| 하네스 평가 | 하네스 자체에 대한 연구와 재현 가능한 평가. [평가 트리](eval/README.md) |

<details>
<summary>저장소 구조</summary>

| 경로 | 들어 있는 것 |
| --- | --- |
| [`harness/`](harness/README.md) | 핸드북, CLI, 게임 제작 키트, 에이전트 API |
| [`gamehub/`](gamehub/README.md) | 브라우저 카탈로그, 빌드 도구, 제출 연동 |
| [`games/`](games/) | 출시 게임 |
| [`integrations/`](integrations/HOSTS.md) | 호스트 설정 안내와 공용 작업 공간 지침 |
| [`eval/`](eval/README.md) | 평가 연구와 벤치마크 |
| [`assets/readme/`](assets/readme/) | 저장소 README에 쓰는 이미지 |
| [`scripts/`](scripts/) | 설치와 릴리스 명령 |

</details>

## 배울 수 있는 것

옆바람이 불 때 얼마나 비껴 겨냥해야 할까요? 눈금 없이 물을 똑같이 나누려면 어떻게 해야 할까요? [22종 게임][gamehub]에서 각각 해 볼 수 있는 것을 소개합니다.

<table>
<tr><th>분야</th><th>게임</th><th>배우는 것</th></tr>
<tr><td rowspan="2" valign="top"><b>수학, AI, 컴퓨터 과학</b> (2)</td><td>Big-O Warehouse</td><td>정렬과 탐색: 비교 횟수, 최선·최악의 경우, n log n 하한, 계수 정렬, 이진 탐색</td></tr>
<tr><td>Three Glass Jars</td><td>병 세 개의 용량으로 물을 똑같이 나눕니다.</td></tr>
<tr><td valign="top"><b>교통과 도시 계획</b> (1)</td><td>Green Wave</td><td>신호 시간: 최소 지체 주기 길이, 포화 교통류율, 녹색 시간 배분, 오프셋, 대기 행렬 길이</td></tr>
<tr><td rowspan="6" valign="top"><b>물리와 공학</b> (6)</td><td>Truss Me!</td><td>평면 트러스 정역학: 절점법, 인장만 받는 케이블, 오일러 좌굴</td></tr>
<tr><td>Light the Town</td><td>전압과 전류, 직렬·병렬 회로, 보존 법칙, 퓨즈 용량 선정</td></tr>
<tr><td>Space Courier</td><td>궤도 역학</td></tr>
<tr><td>Glide Home</td><td>열상승 기류 활공과 최적 비행 속도(speed to fly)</td></tr>
<tr><td>Air Mail</td><td>두 비행경로를 비교해 옆바람이 착지점을 어떻게 옮기는지 봅니다.</td></tr>
<tr><td>Relay 09</td><td>짧은 신호와 긴 신호를 알아듣고 모스 부호로 배의 호출 부호를 해독합니다.</td></tr>
<tr><td rowspan="4" valign="top"><b>생명 과학과 의학</b> (4)</td><td>Ten Winters</td><td>로트카–볼테라 포식자–피식자 모델, 10% 영양 단계 법칙, 환경 수용력</td></tr>
<tr><td>What Will Bloom</td><td>멘델 유전, 독립의 법칙, 불완전 우성, 검정 교배, 연관과 재조합</td></tr>
<tr><td>Auntie Chen's Pills</td><td>약동학: 반감기, 축적과 정상 상태, 부하 용량, 신기능에 따른 용량 조절</td></tr>
<tr><td>Who's Next</td><td>5단계 응급 분류(알고리즘 버전 5, 성인)</td></tr>
<tr><td valign="top"><b>화학과 재료 과학</b> (1)</td><td>Not One Atom</td><td>화학량론: 반응식 맞추기, 한계 반응물, 수득량</td></tr>
<tr><td valign="top"><b>지구 과학과 환경학</b> (1)</td><td>Tomorrow's Sky</td><td>기상학: 전선, 기압 경향, 구름 유형, 풍향 변화, 복사 안개</td></tr>
<tr><td valign="top"><b>사회 과학과 심리학</b> (1)</td><td>Objection!</td><td>미국 연방 증거 규칙</td></tr>
<tr><td valign="top"><b>언어와 언어학</b> (1)</td><td>Piece by Piece</td><td>한자 구조: 뜻 요소와 소리 요소, 상형·지사·형성자(2013 통용규범한자표)</td></tr>
<tr><td rowspan="3" valign="top"><b>디자인과 예술</b> (3)</td><td>Street Band</td><td>기능 화성: 코드 구성음, 토닉–프리도미넌트–도미넌트 진행, 독립적인 외성부, 경향음 해결, 종지</td></tr>
<tr><td>A Flight Through Van Gogh</td><td>해바라기 밭부터 밤의 론강까지 달라지는 색과 붓질을 따라갑니다.</td></tr>
<tr><td>Pip Sings</td><td>짧은 선율을 기억하고, 되풀이할 때 음이 바뀌었는지 알아냅니다.</td></tr>
<tr><td valign="top"><b>경영과 경제</b> (1)</td><td>Twelve Months at the Bank</td><td>통화 정책: 금리 준칙, 기대 부가 필립스 곡선, 정책 시차, 선제 안내</td></tr>
</table>

<details>
<summary>22종 전체 보기</summary>

| 표지 | 게임과 분야 |
| --- | --- |
| [<img src="games/brushwalk/store/keyart-3x4.webp" width="78" alt="A Flight Through Van Gogh">][play-brushwalk] | **A Flight Through Van Gogh** · [플레이][play-brushwalk]<br>*미술 · 색과 붓질* · 제비를 이끌고 그림 열두 점을 지나 엽서 한 장을 가져옵니다. |
| [<img src="games/reef/store/keyart-3x4.jpg" width="78" alt="Pip Sings">][play-reef] | **Pip Sings** · [플레이][play-reef]<br>*음높이와 선율 기억* · 하프로 Pip을 따라 친 다음, Pip이 따라 부를 곡을 연주합니다. |
| [<img src="games/sky/store/keyart-3x4.jpg" width="78" alt="Air Mail">][play-sky] | **Air Mail** · [플레이][play-sky]<br>*옆바람과 궤적* · 종이비행기를 열기구 바구니에 넣습니다. 가는 길에 황금 깃털을 주울 수 있을까요? |
| [<img src="games/garden/store/keyart-3x4.jpg" width="78" alt="Three Glass Jars">][play-garden] | **Three Glass Jars** · [플레이][play-garden]<br>*부피와 용량* · 한 병이 비거나 다른 병이 가득 찰 때만 멈춥니다. 몇 번 만에 꽃에 물을 줄 수 있을까요? |
| [<img src="games/relay/store/keyart-3x4.jpg" width="78" alt="Relay 09">][play-relay] | **Relay 09** · [플레이][play-relay]<br>*모스 부호와 통신* · 부두를 걸으며 부표에 불을 밝혀 안개 속 어선을 인도합니다. |
| [<img src="assets/readme/covers/bridge.en.webp" width="78" alt="Truss Me! 스토어 표지">][play-bridge] | **Truss Me!** · [플레이][play-bridge]<br>*트러스 정역학* · 경간을 보강하고 트럭을 견딜 부재를 고릅니다. |
| [<img src="assets/readme/covers/circuits.en.webp" width="78" alt="Light the Town 스토어 표지">][play-circuits] | **Light the Town** · [플레이][play-circuits]<br>*전기 회로* · 가게에 전선을 잇고 최대 수요 때도 퓨즈를 지킵니다. |
| [<img src="assets/readme/covers/ecology.en.webp" width="78" alt="Ten Winters 스토어 표지">][play-ecology] | **Ten Winters** · [플레이][play-ecology]<br>*개체군 생태학* · 열 번의 겨울 동안 늑대 방사, 사슴 개체 조절, 서식지 관리의 시기를 정합니다. |
| [<img src="assets/readme/covers/genetics.en.webp" width="78" alt="What Will Bloom 스토어 표지">][play-genetics] | **What Will Bloom** · [플레이][play-genetics]<br>*식물 유전* · 손님이 주문한 꽃을 피우려면 어떤 식물을 교배할지 고릅니다. |
| [<img src="assets/readme/covers/glider.en.webp" width="78" alt="Glide Home 스토어 표지">][play-glider] | **Glide Home** · [플레이][play-glider]<br>*장거리 활공* · 상승 기류를 타고 오르고, 해 지기 전에 집에 닿도록 속도를 고릅니다. |
| [<img src="assets/readme/covers/hanzi.en.webp" width="78" alt="Piece by Piece 스토어 표지">][play-hanzi] | **Piece by Piece** · [플레이][play-hanzi]<br>*한자 구조* · 뜻 요소와 소리 요소로 가게 간판을 완성합니다. |
| [<img src="assets/readme/covers/harmony.en.webp" width="78" alt="Street Band 스토어 표지">][play-harmony] | **Street Band** · [플레이][play-harmony]<br>*기능 화성* · 선율에 맞는 코드를 골라 박자에 맞춰 넣습니다. |
| [<img src="assets/readme/covers/monetary.en.webp" width="78" alt="Twelve Months at the Bank 스토어 표지">][play-monetary] | **Twelve Months at the Bank** · [플레이][play-monetary]<br>*통화 정책* · 열두 번의 회의에서 금리를 정해 경기 침체 없이 물가를 안정시킵니다. |
| [<img src="assets/readme/covers/objection.en.webp" width="78" alt="Objection! 스토어 표지">][play-objection] | **Objection!** · [플레이][play-objection]<br>*법정 증거* · 질문을 듣고 근거를 찾아 답변 전에 이의를 제기합니다. |
| [<img src="assets/readme/covers/orbit.en.webp" width="78" alt="Space Courier 스토어 표지">][play-orbit] | **Space Courier** · [플레이][play-orbit]<br>*궤도 역학* · 연료 한 탱크로 정거장 사이에 화물을 배달하도록 분사 시점을 정합니다. |
| [<img src="assets/readme/covers/pharma.en.webp" width="78" alt="Auntie Chen&#x27;s Pills 스토어 표지">][play-pharma] | **Auntie Chen's Pills** · [플레이][play-pharma]<br>*약동학* · 약물 농도가 범위 안에 머물도록 투약 시점을 정합니다. |
| [<img src="assets/readme/covers/reaction.en.webp" width="78" alt="Not One Atom 스토어 표지">][play-reaction] | **Not One Atom** · [플레이][play-reaction]<br>*반응 화학량론* · 배합을 맞추고 주문을 채울 만큼만 붓습니다. |
| [<img src="assets/readme/covers/sorter.en.webp" width="78" alt="Big-O Warehouse 스토어 표지">][play-sorter] | **Big-O Warehouse** · [플레이][play-sorter]<br>*정렬과 탐색* · 로봇의 전력이 떨어지기 전에 맞는 방법을 골라 화물을 정렬합니다. |
| [<img src="assets/readme/covers/traffic.en.webp" width="78" alt="Green Wave 스토어 표지">][play-traffic] | **Green Wave** · [플레이][play-traffic]<br>*교통 신호 시간* · 아침 대기 행렬이 풀리도록 녹색 신호 시간을 정합니다. |
| [<img src="assets/readme/covers/triage.en.webp" width="78" alt="Who&#x27;s Next 스토어 표지">][play-triage] | **Who's Next** · [플레이][play-triage]<br>*응급 분류* · 징후를 읽고 어느 환자를 먼저 볼지 정합니다. |
| [<img src="assets/readme/covers/weather.en.webp" width="78" alt="Tomorrow&#x27;s Sky 스토어 표지">][play-weather] | **Tomorrow's Sky** · [플레이][play-weather]<br>*일기 예보* · 구름, 바람, 기압을 읽고 내일의 예보 깃발을 올립니다. |
| [<img src="games/wreck-it/store/cover-3x4.en.webp" width="78" alt="WRECK IT!">][play-wreck-it] | **WRECK IT!** · [플레이][play-wreck-it]<br>카페를 쓰러뜨리지 않고 일부를 철거합니다. · [TAN-Yiyang](https://github.com/TAN-Yiyang) |

</details>

## 로드맵

- **AI, 코딩, 데이터 과학 게임.** 지금 컴퓨팅을 다루는 게임은 Big-O Warehouse 하나뿐입니다. 다음은 머신 러닝(과적합, 경사 하강법의 학습률), 데이터 과학(A/B 테스트 유의성, 표본 편향), 그 밖의 프로그래밍 주제입니다.
- **더 전문적인 제작 파이프라인.** 실제 스튜디오처럼 동작하는 게임 제작. 설계, 아트, 오디오, QA, 프로덕션의 역할을 더 분명히 하고, 각 역할이 자기 인계와 리뷰를 갖습니다.
- **모든 게임에 전문적인 비주얼.** 게임마다 자기 스타일로 만든 아트, 주류 생성 서비스로 만든 3D 모델·효과음·음성·음악. 오픈 라이선스 에셋을 먼저 찾아 출처를 밝힙니다.
- **제작 캔버스.** 게임 하나의 설계, 아트, 오디오, 코드, 플레이테스트 스크린샷을 나란히 놓아, 한곳에서 게임 전체를 보고 조정할 수 있게 합니다.
- **모드와 플러그인 마켓플레이스.** 이미 가진 게임용 모드와 에이전트에게 새 기술이나 도구를 가르치는 플러그인을 GameHub에서 공유하고 평가합니다.
- **플레이어와 에이전트를 위한 더 많은 과목.** [Three Glass Jars][play-garden]의 부피 퍼즐을 바탕으로 확률과 기하 게임을 만듭니다. 역사, 지리, 문학, 철학에 관한 커뮤니티 게임도 환영합니다.
- **온라인 멀티플레이.** 친구와 온라인으로 함께 플레이합니다. 위 항목들보다 우선순위가 낮습니다.

## 감사의 말

프로젝트에서 출처를 밝힌 도구, 구성 요소, 자료입니다. 라이선스 전문과 번들 구성 요소의 출처는 [서드파티 고지](THIRD_PARTY_NOTICES.md)를 보세요.

**훌륭한 게임 제작 하네스 프로젝트들:** Claude-Code-Game-Studios · awesome-gamedev-agent-skills · novel-to-game · godogen · OpenGame

<details>
<summary>도구와 호스트</summary>

Codex · Claude Code · WorkBuddy · CodeBuddy · Gemini CLI · Antigravity CLI · Cursor · OpenCode · DeepSeek Harness · GitHub Copilot · nanobot · Blender · Node.js · npm · npx · Python · Gitleaks · Docker · GitHub · GitHub Actions · Playwright · Chromium · Chrome · Firefox · WebKit · Safari · FFmpeg · Sharp · Pillow · NumPy · glTF Transform

</details>

<details>
<summary>런타임과 엔진</summary>

Phaser · Three.js · Godot · Unity · Tone.js · Ink · inkjs · Gymnasium · PettingZoo · CleanRL · PyTorch · Verifiers · ICU · CLDR · Unicode

</details>

<details>
<summary>에셋 출처와 라이선스</summary>

Kenney · Interface Sounds · KayKit · Quaternius · Poly Haven · Pixel Frog · Game-icons.net · SubspaceAudio · Project Utopia · SketchyLogic · itch.io · Creative Commons · MIT · SIL Open Font License · Microsoft · IBM Corp · Mapbox · Three.js Authors · Richard Davey · Arnout Kazemier · Vladimir Agafonkin · Don McCurdy · Christoph Guttandin · Yotam Mann · inkle Ltd · inkjs contributors · Stefan Gustavson and Ian McEwan · The Anton Project Authors · The Atkinson Hyperlegible Next Project Authors · The Barlow Project Authors · The Cormorant Project Authors · The Fraunces Project Authors · The Instrument Serif Project Authors · The Outfit Project Authors · The Silkscreen Project Authors

</details>

<details>
<summary>지식 출처와 표준</summary>

| 출처 | 쓰인 곳 |
| --- | --- |
| Federal Rules of Evidence; Cornell LII; United States Courts; UNCITRAL | 법정 증거 규칙과 법령 원문 |
| Emergency Severity Index Handbook (ENA); American Red Cross | 응급 분류 단계와 평가 |
| OpenStax Biology 2e; Mendel | 개체군 동역학과 유전 |
| OpenStax Chemistry 2e; IUPAC; CIAAW Standard Atomic Weights | 화학량론과 원자량 |
| University Physics; Ohm; Kirchhoff | 전기 회로 |
| Baker & Haynes, Engineering Statics | 트러스 부재력과 평형 |
| Katzung, Basic & Clinical Pharmacology; FDA; PubMed; StatPearls | 약동학과 임상 자료 |
| NASA (Glenn, NSSDCA, JPL Basics of Space Flight); ESA; Kepler; Hohmann | 궤도 역학과 궤도 전이 |
| Federal Reserve; European Central Bank; John B. Taylor; Milton Friedman; American Economic Review | 통화 정책 준칙과 전달 경로 |
| FAA Glider Flying Handbook; MacCready | 활공과 최적 비행 속도 |
| FHWA Traffic Signal Timing Manual; Webster | 신호 시간과 대기 행렬 |
| WMO International Cloud Atlas; NOAA National Weather Service; Met Office; UCAR | 구름, 전선, 예보 |
| EPA; USGS; Biological Conservation; National Geographic Society; FAO; USDA | 생태, 지형, 농업 |
| Cormen et al., Introduction to Algorithms; Knuth, The Art of Computer Programming; GS1 | 정렬, 탐색, 물품 식별 |
| Shuowen Jiezi; Table of General Standard Chinese Characters; CHISE IDS; cjkvi-ids; Wikisource | 한자 구조와 글리프 데이터 |
| Open Music Theory | 기능 화성과 박자 |
| LibreTexts; VIVA Pressbooks; Macmillan; W. H. Freeman; NGSS | 개방형 교과서와 과학 표준 |
| NFPA; ISO; ITU-R BS.1770-5 and BS.2434; GANG IESD; Sony ASWG-R001 | 안전 표준과 오디오 음량 |
| MDN; W3C WCAG; Apple HIG; Game Accessibility Guidelines; Xbox Accessibility Guidelines | 브라우저 API와 접근성 |
| Netflix Timed Text Style Guide; Fitts; Hick; Nielsen Norman Group; Journal of Memory and Language; CHI PLAY | 자막, 인터페이스 타이밍, 플레이어 연구 |
| Ron Gilbert; Emily Short; Daniel Cook; Raph Koster; Ian Schreiber; Keith Burgun; Side | 퍼즐 의존성, 서사 구조, 스킬 아톰, 밸런스, 무작위성, 음성 제작 |
| Clint Hocking; Don Carson; Henry Jenkins; The Art of Failure (MIT Press); ScreenSkills; V&A | 서사, 세계관 구축, 제작 역할 |
| Oklab; Color and Light; Figure Drawing for All It's Worth; Framed Ink; How to Render; The Illusion of Life; SIGGRAPH | 색, 드로잉, 구도, 애니메이션 |
| The Art of Screenshake (Jan Willem Nijman); Juice It or Lose It (Martin Jonasson, Petri Purho); Math for Game Programmers (GDC); Robert Penner | 게임 필, 카메라 피드백, 이징 |
| Chris Wilson; Winifred Phillips | 오디오 스케줄링과 레이어드 음악 |
| King Arthur Baking; Royal Mail; UPS; Lufthansa | 특정 결정의 근거가 된 공개 서비스 정책 |

</details>

<details>
<summary>서비스와 연동</summary>

AGX · Cloudflare · OpenAI · GPT Image · ImageGen · VideoGen · ElevenLabs · Tencent

</details>

## WeChat 그룹

**AGX 平台交流群 7**(AGX 플랫폼 교류 그룹 7)에 들어와 게임 제작을 이야기하고, 경험을 나누고, 개선점을 제안해 주세요. WeChat으로 QR 코드를 스캔하거나 이미지를 눌러 원본 크기로 보세요.

<p align="center">
<a href="https://github.com/HKUDS/Game-Anything/blob/main/assets/readme/wechat-group.png"><img src="assets/readme/wechat-group.png" width="360" alt="AGX 커뮤니티 그룹 7 WeChat QR 코드"></a>
</p>

QR 코드는 **2026년 12월 23일 전까지** 유효합니다.

## 기여하기

[기여 안내](CONTRIBUTING.md)는 하네스 변경과 게임 카탈로그 기여를 다룹니다. [보안 신고](SECURITY.md)는 비공개 취약점 신고를 다룹니다.

## 라이선스

이 프로젝트는 [`MIT` 라이선스](LICENSE)를 따릅니다. 번들 구성 요소는 [서드파티 고지](THIRD_PARTY_NOTICES.md)에 적힌 각자의 조건을 따릅니다.

[node-requirement]: package.json
[python-requirement]: harness/agent-api/python/pyproject.toml
[project-license]: LICENSE

<!-- BEGIN SITE LINKS -->

[license-badge]: https://img.shields.io/badge/License-MIT-green
[node-badge]: https://img.shields.io/badge/Node.js-%3E%3D20.10.0-339933
[python-badge]: https://img.shields.io/badge/Python-%3E%3D3.10-3776ab
[ci-workflow]: https://github.com/HKUDS/Game-Anything/actions/workflows/test.yml
[gamehub]: https://agx.cool/#/gamehub
[play-bridge]: https://bridge.gameanything.cc/game/index.html?lang=en
[play-brushwalk]: https://brushwalk.gameanything.cc/game/index.html?lang=en
[play-circuits]: https://circuits.gameanything.cc/game/index.html?lang=en
[play-ecology]: https://ecology.gameanything.cc/game/index.html?lang=en
[play-garden]: https://garden.gameanything.cc/game/index.html?lang=en
[play-genetics]: https://genetics.gameanything.cc/game/index.html?lang=en
[play-glider]: https://glider.gameanything.cc/game/index.html?lang=en
[play-hanzi]: https://hanzi.gameanything.cc/game/index.html?lang=en
[play-harmony]: https://harmony.gameanything.cc/game/index.html?lang=en
[play-monetary]: https://monetary.gameanything.cc/game/index.html?lang=en
[play-objection]: https://objection.gameanything.cc/game/index.html?lang=en
[play-orbit]: https://orbit.gameanything.cc/game/index.html?lang=en
[play-pharma]: https://pharma.gameanything.cc/game/index.html?lang=en
[play-reaction]: https://reaction.gameanything.cc/game/index.html?lang=en
[play-reef]: https://reef.gameanything.cc/game/index.html?lang=en
[play-relay]: https://relay.gameanything.cc/game/index.html?lang=en
[play-sky]: https://sky.gameanything.cc/game/index.html?lang=en
[play-sorter]: https://sorter.gameanything.cc/game/index.html?lang=en
[play-traffic]: https://traffic.gameanything.cc/game/index.html?lang=en
[play-triage]: https://triage.gameanything.cc/game/index.html?lang=en
[play-weather]: https://weather.gameanything.cc/game/index.html?lang=en
[play-wreck-it]: https://wreck-it.gameanything.cc/game/launch.html?lang=en

<!-- END SITE LINKS -->

<div align="center">

<p>
  <img src="https://visitor-badge.laobi.icu/badge?page_id=HKUDS.Game-Anything&style=for-the-badge&color=00d4ff" alt="조회수">
</p>

</div>

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=HKUDS/Game-Anything&type=Date)](https://star-history.com/#HKUDS/Game-Anything&Date)
