# Nodi 프론트엔드 구조

## 화면과 동작의 기준

홈을 열면 개인 메모를 바로 편집할 수 있다. `WorkbenchRail`에서 홈, 공유 페이지, 받은 편지함, 휴지통, 프로필에 접근한다. `WorkspaceSidebar`에서는 여러 폴더를 동시에 펼칠 수 있다. 전체·최근·즐겨찾기 목록은 문서 제목을 한 줄로 표시한다. 최근 문서와 즐겨찾기는 처음에 네 개씩 표시하며 전체 보기와 카드 보기를 제공한다. 수정 날짜와 본문 미리보기는 카드 보기에서만 표시한다. 로그인 전에도 현재 브라우저에 저장된 메모를 검색할 수 있다.

`DocumentTabs`는 홈과 열어 둔 문서의 ID를 메모리에 유지한다. 계정을 바꾸면 목록을 초기화한다. 탭을 바꾸거나 활성 탭을 닫으면 기존 `openPage` 경로로 이동한다. 탭별로 편집기나 저장 큐를 따로 만들지 않는다. 탭이 한 줄에 다 들어가지 않으면 가로로 스크롤하고 가려진 쪽 가장자리만 흐리게 표시한다. `useTabStrip`은 현재 탭이나 헤더 폭이 바뀔 때 선택한 탭을 보이는 범위로 이동한다. 공유 페이지에서는 받은 문서와 보낸 문서를 구분하고, 상대방과 검색어로 범위를 좁힐 수 있다.

편집 가능한 문서의 하단에는 도구 모음이 한 줄만 표시된다. 평소에는 `WritingToolbar`가 보이며, 텍스트를 선택하면 같은 자리에 BlockNote 서식 도구가 표시된다. 블록을 선택하면 `BlockSelectionToolbar`로 바뀐다. 터치 전용 화면에서는 하단의 점 여섯 개로 현재 블록을 선택한다. 도구 모음 폭이 510px 이하이면 이동·복사·복제·삭제는 더보기에서 실행한다. `Alt+F10`으로 도구 모음에 들어갈 수 있다. `Esc`는 열린 블록 메뉴부터 닫는다. 집중 모드에서는 평상시 하단 도구를 숨기고 텍스트를 선택할 때만 가까이에 서식 메뉴를 띄운다. 블록을 선택하는 동안에는 하단에 블록 작업을 표시한다.

페이지 설정은 일반, 아이콘, 커버 탭으로 나뉜다. 문서 위의 아이콘으로 열면 아이콘 탭으로 바로 이동한다. `PageGlyph`는 기존 이모지와 `line:<심볼 ID>:<색상 ID>` 형식을 함께 처리한다. 심볼의 실제 색은 테마별로 선택한다.

커버의 키와 표시 이름, 색상, 이미지 경로는 `page-settings/covers.ts`에서 관리한다. 사진은 설정과 목록에서는 작은 WebP를, 문서와 미리보기 패널에서는 큰 WebP를 사용한다. 사진의 세로 위치는 페이지별 `coverPosition`에 0~100 사이의 값으로 저장하고 커버를 교체하면 초기화한다. 목록에서 제외한 커버도 이전 키로 계속 표시한다. [사진별 출처](./cover-credits.md)

문서 커버는 새 문서에서 기본값이 `none`이다. 기존 문서의 커버는 저장된 값을 유지하며, 표시 여부는 `useWorkspaceTheme`에서 브라우저별 `nodi:show-covers`로 관리한다. ‘더 보기’에서 커버를 켜거나 숨기면 다른 사용자의 화면에는 영향을 주지 않는다. 설정에서 문서 커버 자체를 선택하면 해당 문서에 저장하고 현재 브라우저에서 커버를 표시한다. 일러스트는 문서와 미리보기 패널에서만 움직인다. 브라우저별 `nodi:cover-motion`을 끄거나 운영체제에서 동작 줄이기를 설정하면 정지 화면을 표시한다.

‘작게’를 선택하면 본문과 페이지 제목, 블록 제목의 크기가 함께 조절된다. 미리보기는 열어 본 문서의 설정을 따른다.

속성은 수정 시간 옆에서 펼치며 페이지를 바꾸면 다시 접힌다. 본문과 페이지 설정에서 같은 `PageChoicePicker`를 사용한다. 상태와 태그의 선택값은 `status`와 `tags`에, 페이지별 선택지와 색은 `statusOptions`와 `tagOptions`에 저장한다. 개인 태그 목록에서 제안만 한 항목은 공유 문서에 저장하지 않는다. 페이지 속성 편집에서 숨긴 항목은 `hiddenProperties`에 기록하며 기존 값은 보존한다.

댓글, 하위 페이지 미리보기, 페이지 설정은 오른쪽에 하나씩 열린다. `SidePanelHeader`와 `useSidePanelMotion`으로 헤더 모양과 전환 동작을 통일한다. 폭이 1220px 이상인 일반 편집 화면에서는 본문 옆에 공간을 확보하고, 좁은 화면과 집중 모드에서는 본문 위에 띄운다. 페이지 설정은 본문 위에 뜰 때만 키보드 초점을 패널 안으로 제한한다.

화면 폭이 850px 이하일 때 사이드바는 닫힌 상태로 시작하고 페이지 이동 시 닫힌다. 데스크톱에서 정한 열림 상태는 창 크기를 바꿔도 유지된다.

`src/styles/index.css`는 기존 편집기 스타일 다음에 불러온다. 글자 크기와 굵기, 4px 단위의 간격, 공통 색상과 컨트롤은 `controls.css`, 전체 배치와 탭은 `shell.css`, 노트 목록과 탐색 메뉴는 `notebook.css`, `folders.css`, `folder-jump.css`, `navigation-menus.css`, 본문은 `home.css`, `editor.css`, `editor-side-menu.css`, `writing-toolbar.css`에서 관리한다. 표와 입력 메뉴는 `data.css`, 계정 설정은 `settings.css`, 페이지 설정은 `page-settings.css`, `page-choices.css`, `appearance-gallery.css`, 검색·알림·휴지통은 `panels.css`, 댓글·페이지 미리보기·페이지 설정의 공통 레이아웃은 `document-panels.css`, 댓글 목록과 입력창은 `block-comments.css`, 공유 목록과 초대창은 `features/sharing/sharing.css`에 둔다.

`e2e/workspace-ui.spec.ts`에서 탭 간 편집 분리와 브라우저 기록, 본문 서식, 집중 모드, 목록 전환, 폴더 키보드 조작, 모바일 메뉴, 커버 변경과 설정 창의 초점 이동을 확인한다. 패널 전환, 긴 문서의 스크롤 위치, 답글 작성은 `e2e/side-panels.spec.ts`에서 검사한다. 블록 첫 줄 정렬과 도구 전환, 단축키, 미리보기 메뉴는 `e2e/editor-controls.spec.ts`에서, 터치 조작은 `e2e/mobile.spec.ts`에서 확인한다. 공유 목록과 초대는 `e2e/shared-pages-ui.spec.ts`에서 검사한다.

커버 위치와 움직임은 `e2e/page-covers.spec.ts`, 심볼 검색과 선택은 `e2e/page-symbols.spec.ts`, 글자 크기와 커버 높이는 `e2e/page-typography.spec.ts`, 페이지별 속성 변경과 복원은 `e2e/page-properties.spec.ts`에서 검사한다.

페이지 설정은 기존 JSON에 선택 필드를 추가했다. 서버 API와 권한, 공유 상속은 유지한다. 커밋·푸시·배포 없이 로컬에서 작업한다.

## 진입점과 상태 소유권

| 모듈 | 책임 |
| --- | --- |
| `src/App.tsx` | 계정과 캐시의 소유자를 확인하고 Workspace 마운트 |
| `features/workspace/Workspace.tsx` | 헤더·사이드바·본문·패널·다이얼로그 조립 |
| `features/workspace/useWorkspaceController.ts` | 각 기능의 훅과 명령 연결, 현재 페이지 권한·표시 상태 계산 |
| `features/workspace/useWorkspaceState.ts` | 문서·폴더·공유·댓글 상태, 초기 캐시, 현재 페이지 메타데이터 |
| `features/workspace/useWorkspacePanels.ts` | 열린 패널·메뉴·삭제 확인 상태와 화면 요소 참조 |
| `features/account/useAccountState.ts` | 현재 계정·인증 전환·회원 목록 상태 |
| `features/sync/useSyncState.ts` | 서버 기준 스냅샷·저장 큐·충돌·문서 로딩 참조 |
| `features/documents/useStarterPresets.ts` | 시작 프리셋·태그·프리셋 적용 상태 |

상태는 해당 훅에서 한 번만 소유한다. 화면은 상태와 명령을 props로 받으며 별도의 문서 사본을 만들지 않는다. `useWorkspaceController`는 연결을 담당하고, 저장·생성·삭제·복제의 실제 구현은 아래 기능 모듈에 둔다.

`create…` 함수는 훅을 호출하지 않는 명령 생성 함수다. 매 렌더에서 현재 상태를 받아 기존 이벤트 처리의 캡처 시점을 유지한다. 아직 초기화되지 않은 다른 기능의 명령이 필요하면 콜백으로 연결하며, 렌더 중 실행하지 않는다. 최신 문서·계정 확인이 필요한 비동기 처리는 기존 ref와 소유자 검사를 사용한다.

## 기능별 수정 위치

| 기능 | 모듈 |
| --- | --- |
| 로컬 저장과 서버 캐시 반영 | `workspace/workspace-cache-controller.ts`, `documents/page-draft.ts` |
| 서버 저장·버전 확인·충돌 선택 | `sync/page-persistence.ts` |
| 초기 동기화·백그라운드 재조회 | `sync/useWorkspaceBootstrap.ts`, `usePageRevalidation.ts`, `usePublicPage.ts` |
| 자동 저장·설정 동기화 | `sync/usePageAutosave.ts`, `useFolderAutosave.ts`, `usePreferenceSync.ts` |
| 실시간 협업 | `sync/usePageRealtime.ts`, `page-patch.ts`, `server-mappers.ts` |
| 페이지 전환·뒤로 가기 | `documents/usePageNavigation.ts`, `usePagePreviewNavigation.ts` |
| 제목·속성·보관 상태 | `documents/usePageMetadata.ts`, `page-actions.ts` |
| 페이지 생성·프리셋 | `documents/page-creation.ts`, `starter-preset-actions.ts`, `starter-preset-persistence.ts` |
| 휴지통·복원·영구 삭제 | `documents/trash-actions.ts`, `TrashView.tsx` |
| 회원 공유·공유 목록 갱신 | `sharing/page-share-actions.ts`, `shared-page-refresh.ts`, `useSharingDirectory.ts` |
| 로그인·로그아웃·프로필 | `account/account-actions.ts`, `useAccountSynchronization.ts` |
| 알림·목록·경로 계산 | `workspace/useInbox.ts`, `useWorkspaceOverview.ts` |
| 작업 결과 알림 | `workspace/useWorkspaceNotices.ts`가 표시 시간을 관리한다. `workspace/WorkspaceNotice.tsx`는 편집 화면 또는 열려 있는 패널 한 곳에만 표시하며, `styles/notice.css`에서 도구 모음의 툴팁과 겹치지 않도록 위치를 정한다. |
| 문서 본문·BlockNote 이벤트 연결 | `documents/DocumentEditor.tsx`, `editor/DocumentEditorContent.tsx` |
| 공유·미리보기·문맥 메뉴 조립 | `workspace/WorkspaceFloatingPanels.tsx` |
| 페이지 설정·본문 너비와 글자 크기·패널 닫기 | `page-settings/PageSettingsDialog.tsx`, `PageDisplayOptions.tsx`, `usePageSettingsPanel.ts` |
| 커버와 아이콘 선택 | `page-settings/PageAppearance.tsx`, `PageIconPicker.tsx`, `covers.ts`, `line-icons.ts`, `choice-keys.ts`, `page-icons.ts` |
| 검색·계정 설정·로그인·삭제 확인 조립 | `workspace/WorkspaceDialogs.tsx` |

### 블록 편집

`editor/useBlockSelection.ts`는 선택 상태와 기능 연결을 담당한다. 범위 선택과 스크롤은 `useMarqueeSelection.ts`, 드래그는 `block-drag.ts`, 키보드는 `block-keyboard.ts`, 클립보드는 `block-clipboard.ts`에 있다. 이동·복제·삭제는 `block-edit-actions.ts`, 색상·유형은 `block-format-actions.ts`, 문맥 메뉴는 `block-context-actions.ts`에 둔다. 선택 영역과 댓글·참여자 표시 위치는 `useBlockOverlayLayout.ts`에서 계산한다. `EditorSideMenu.tsx`는 본문과 미리보기에서 블록 자체의 첫 줄 높이를 기준으로 추가·드래그 버튼을 배치한다. `BlockSelectionMenu.tsx`의 메뉴는 하단 도구 모음의 버튼에 연결한다.

### 사이드바

`useFolderBrowser.ts`는 펼친 폴더 ID와 목록 필터를 관리한다. 문서를 열면 해당 문서가 있는 경로를 펼치고 다른 폴더의 상태를 유지한다. 상위 폴더를 접었다가 다시 열면 하위 폴더를 펼쳐 둔 상태가 복원된다. 이 상태는 현재 화면에서만 유지하며 계정이 바뀌면 초기화한다. 폴더를 열고 닫을 때 문서, 탭, 브라우저 기록과 서버의 `collapsed` 값은 바뀌지 않는다.

`FolderList.tsx`는 폴더와 문서를 저장한 순서대로 표시한다. 모든 행의 높이와 선택 영역의 너비는 같고, 폴더 깊이에 따라 아이콘과 제목만 들여쓴다. `FolderRow.tsx`는 데스크톱에서 접힌 폴더 옆에 바로 아래 문서와 폴더의 합을 표시한다. `FolderContents.tsx`는 펼치고 접는 애니메이션을 관리한다. 접히는 동안에는 `inert`를 적용해 키보드와 드래그 대상에서 제외한다. `revealLibraryItem.ts`는 항목이 화면 밖에 있을 때 노트 목록만 스크롤한다.

`FolderJump.tsx`의 폴더 바로가기는 모든 폴더의 전체 경로를 한 목록으로 보여 준다. 폴더가 7개 이상이면 이름이나 경로로 검색할 수 있다. ‘모두 접기’는 하위 폴더까지 초기화한다. 목록에서 위아래 방향키로 항목을 선택한다. 오른쪽 방향키로 폴더를 펼치거나 첫 항목으로 이동한다. 왼쪽 방향키로 폴더를 접거나 상위 폴더의 제목으로 이동한다.

상단 추가 버튼과 하단 ‘새 페이지’는 최상위에 항목을 만든다. 폴더 안에 문서를 만들 때는 폴더 행의 추가 버튼이나 작업 메뉴를 사용한다. 터치 화면에서는 작업 메뉴가 항상 보인다. 하위 폴더 생성은 작업 메뉴에서 지원한다.

`useSidebarNavigation.ts`는 메뉴, 이름 변경, 드래그를 연결한다. 폴더 작업은 `sidebar-folder-actions.ts`, 문서 이동과 정렬은 `sidebar-page-actions.ts`에서 처리한다. `useSidebarPageDrag.ts`와 `useSidebarFolderDrag.ts`는 `sidebar-model.ts`의 위치 판정과 정렬 규칙을 공유한다. 폴더 제목 중앙에 놓으면 해당 폴더 안으로 이동하고 위아래 가장자리에 놓으면 폴더 앞이나 뒤에 배치된다. ‘내 노트’ 또는 ‘로컬 노트’에 놓으면 최상위로 이동한다.

### 표와 타임라인

`features/database/database-model.ts`가 데이터 타입과 이벤트 이름을 소유한다. 저장·동기화 모듈에서 타입이 필요할 때 UI 컴포넌트를 가져오지 않고 이 모델을 직접 참조한다.

`features/database/InlineDatabase.tsx`는 표 상태·동기화와 하위 화면을 연결한다. 뷰·속성·행 명령은 `database-view-actions.ts`, `database-property-actions.ts`, `database-record-actions.ts`로 분리했다. 테이블, 셀, 타임라인, 필터, 정렬, 툴바, 휴지통과 팝오버는 각각의 컴포넌트가 담당한다. `src/InlineDatabase.tsx`는 기존 진입점과 호환되는 내보내기만 남겼다.

## 공통 컴포넌트

`components/ui`의 Button·Input·Textarea·Select·DatePicker·확인창·초점 관리·툴팁을 유지한다. Input·Textarea의 `appearance="inline"`은 원래 DOM·CSS를 유지하며 네이티브 속성과 ref를 전달한다. 파일 업로드·체크박스는 네이티브 요소를 유지한다. Select는 Radix의 키보드·초점 동작을 사용한다.

## 보존해야 할 동작

- 다른 페이지로 이동하기 전에 기존 페이지를 저장하고 해당 페이지의 실시간 패치를 전송한다. 이후 문서 ID와 편집기 내용을 교체한다.
- 뒤로 가기·지연된 서버 응답·업로드 완료는 해당 문서 ID와 로딩 버전을 확인한다.
- 계정 전환 전에는 본문과 메모리의 표 초안을 보관한다. 소유자가 바뀐 뒤에는 이전 계정의 콜백으로 캐시를 쓰지 않는다.
- 권한이 바뀌면 편집 가능 상태를 동기적으로 적용한다. 원격 편집 반영 시 선택·스크롤 보존 경로를 유지한다.
- 프리셋·복사·미리보기의 표 ID와 스냅샷은 기존 규칙에 따라 복제한다.
- 상위 페이지의 회원 공유 상속과 하위 페이지 생성·조회 동작을 유지한다.

## 분리 결과

이번 작업 시작 시점과 비교한 실제 구현 파일의 줄 수다. 타입 선언과 import를 포함한다.

| 파일 | 이전 | 이후 |
| --- | ---: | ---: |
| `Workspace.tsx` | 4,159 | 295 |
| `InlineDatabase.tsx` | 3,528 | 376 |
| `useBlockSelection.ts` | 1,972 | 488 |
| `useSidebarNavigation.ts` | 1,052 | 229 |

새 `useWorkspaceController.ts`는 521줄로 기능 모듈을 연결한다. 기존 대형 파일의 구현 전체를 다른 파일 하나로 옮기지 않았다.

## 이전 컴포넌트 분리 당시의 검증 기록

- TypeScript 검사와 프로덕션 빌드 통과. 기존 500 kB 초과 번들 경고는 남아 있다.
- 런타임 import 순환 의존 없음.
- 페이지 격리 회귀 10개 통과: 뒤로 가기·실행 취소·지연 응답·권한 회수·이동 전 협업 저장.
- 전체 회귀 **484개 통과**(15.0분): Chromium, Firefox, WebKit, 모바일 Chrome/WebKit. 기존 `e2e` 검사는 수정하지 않았다.
- 격리된 PostgreSQL, MinIO, API를 사용하는 실제 연동 **30개 통과**(1.8분): 첨부, 공동 편집, 하위 페이지 공유 상속과 권한 변경. 개발용 사용자와 문서 데이터는 사용하지 않았다.
- 마지막 드래그와 범위 선택의 공통 타입 정리 뒤 TypeScript와 빌드를 다시 통과했고, 테스트한 버전과 최종 버전의 프로덕션 산출물 318개가 바이트 단위로 동일했다.
- `git diff --check` 통과.
- 분리한 화면 조각을 펼친 JSX 구조에서 태그·속성·클래스·텍스트의 순서가 기존과 같음을 확인했다. CSS 세 파일도 작업 시작 시점과 동일하다.

분리 전후 비교에서 블록 선택·사이드바·표의 명령 함수 본문은 동일하다. 워크스페이스의 문서 전환에서는 기존 선택 초기화 코드를 콜백으로 연결했고, 권한 확인·홈 포커스는 분리한 상태 객체를 참조하도록 바꿨다. 이 정적 비교는 브라우저 검증을 대체하지 않는다.

### 초기 연동 검사 실패와 재검증

첫 실제 연동 실행은 28/30, 다음 전체 실행은 29/30이었다. Firefox의 표 커서 검사는 원격 변경을 보내기 전에 첫 클릭부터 `line-60` 대신 문서 끝 `line-89`에 커서가 잡혔다. 작업 시작 전 소스를 별도 임시 앱으로 실행해 같은 Firefox 전체 동선을 두 번 비교했으며, 동일한 시작 커서 실패를 1회 재현했다(19/20 통과).

연동 검사는 셀의 넓은 빈 중앙 대신 텍스트 안쪽을 클릭하고, 기존 로컬 커서 확인에 더해 상대방 커서도 `line-4`에 있는지 확인하도록 보완했다. 기존 선택, 스크롤, 동기화, 서버 저장 검증은 유지했다. 이 보완 뒤 현재 소스의 실제 연동 30개 전체가 통과했다. 애플리케이션의 클릭 처리 로직은 바꾸지 않았다.

첫 WebKit 업로드 검사에서도 첨부 URL의 본문 저장을 기다리는 검사가 1회 실패했다. 같은 소스의 관련 Firefox와 WebKit 반복 검사 12개와 후속 전체 실행에서는 재현되지 않았다. 이 실패의 원인은 확정하지 않았으며, 별도의 애플리케이션 수정으로 해결했다고 간주하지 않는다.
