# BWCTheme Tools

BeWITH Chat 테마(`.bwctheme`)를 만들고 편집하거나, 기존 `*.ktheme` 파일을 `.bwctheme`으로 변환하는 도구입니다. 웹 도구는 브라우저에서 실행되며, 테마와 프로젝트 파일을 서버로 전송하거나 서버에 저장하지 않습니다.

[웹에서 BWCTheme Tools 열기](https://mikoto52.github.io/bwctheme-tools/)

## 제작 도구

1. 기본 정보와 밝은·어두운 색상을 설정하고, 필요한 곳에 PNG를 첨부합니다. **가져오기**에서 `*.ktheme`, 기존 `.bwctheme`, 작업 ZIP을 열어 편집을 시작할 수도 있습니다.
2. 친구·대화 목록, 대화방, 더보기, 잠금 화면, PC 미리보기에서 테마를 확인합니다. 화면 요소를 누르면 관련 편집 항목으로 이동할 수 있습니다.
3. **내보내기**에서 검사 결과를 확인한 뒤 `.bwctheme`을 내려받습니다. BeWITH Chat의 **설정 → 테마 → 테마 가져오기**에서 적용할 수 있습니다.

배경, 하단 탭, 기본 프로필, PIN 이미지, 여덟 가지 말풍선 상태를 편집할 수 있습니다. PNG는 항목별로 바로 첨부하고, 파일명 끝의 `@2x`·`@3x`로 배율을 지정할 수 있습니다. 높은 배율 PNG로 빠진 낮은 배율을 만들거나, 말풍선의 늘어나는 영역을 이미지 위에서 조정할 수도 있습니다.

**색상 → 하단 탭바**에서 배경, 일반 탭 아이콘·이름, 선택 탭 이름과 아이콘 배경을 설정할 수 있습니다. **기본 정보 → 반투명 상단·하단 바**를 **사용 안 함**으로 바꾸고 친구 목록, 대화 목록 또는 더보기 화면에서 확인하세요.

**작업 ZIP 저장**은 설정, PNG, 미리보기 모드를 `.bwcproject.zip`에 저장합니다. 다른 기기에서도 **가져오기**로 작업을 이어갈 수 있습니다.

## 변환 도구

상단의 **변환 도구**에서 `*.ktheme` 파일을 선택하면 `.bwctheme`과 JSON 변환 보고서를 내려받을 수 있습니다. 변환 후 색상이나 이미지를 수정하려면 제작 도구에서 원본 파일을 **가져오기**로 열면 됩니다.

변환은 대화방·목록 배경, 말풍선, 기본 프로필, 친구·대화·더보기 탭 아이콘, 잠금 화면을 지원합니다. 지원하지 않는 항목과 변환 경고는 보고서에 기록됩니다. 일부 색상과 레이아웃은 BeWITH Chat에서 다르게 표시될 수 있습니다. 웹 변환기의 입력 한도는 32 MiB, ZIP 항목은 4,096개, 압축 해제 크기는 128 MiB, CSS는 1 MiB입니다.

## Python 변환기

macOS와 Windows에서 Python 3.6 이상으로 실행할 수 있습니다. 설치해야 할 pip 패키지는 없습니다.

| 작업 | 명령 |
| --- | --- |
| macOS GUI | `python3 ktheme2bwctheme.py` |
| Windows GUI | `py -3 ktheme2bwctheme.py` |
| 명령줄 | `python3 ktheme2bwctheme.py input.ktheme output.bwctheme` |

GUI에서 **파일 선택 → 변환 및 저장**을 사용하세요. 명령줄에서는 새 출력 파일명을 지정하세요. Windows에서 Python Launcher를 쓰면 `python3` 대신 `py -3`을 사용합니다. 복사한 이미지, 매핑하지 않은 파일·CSS 속성, 경고를 파일로 남기려면 다음처럼 실행하세요.

```sh
python3 ktheme2bwctheme.py input.ktheme output.bwctheme > mapping-report.json
```

GUI에는 Tkinter가 필요합니다. macOS Homebrew에서는 Python 버전에 맞는 `python-tk`를 설치하세요. Windows에서는 Python 설치 관리자의 **tcl/tk and IDLE** 구성 요소를 사용하세요.

## 웹 빌드와 배포

로컬에서 실행하려면 Node.js 22 이상이 필요합니다.

```sh
cd web
npm ci
npm start
```

[제작 도구](http://127.0.0.1:3001/)가 기본 페이지이고, [변환 도구](http://127.0.0.1:3001/converter.html)는 `converter.html`에서 열립니다.

정적 호스팅에 올리려면 `web/`에서 `npm run build`를 실행하고 `web/dist/`의 내용물을 배포하세요. HTTPS 정적 호스팅에서 하위 경로를 사용할 수 있으며, 호스팅 환경에 Node.js나 Python은 필요하지 않습니다.

GitHub Pages에서는 **Settings → Pages → Source → GitHub Actions**를 선택하고, **Actions → Publish BWCTheme Tools to GitHub Pages → Run workflow**를 실행하세요. 워크플로가 정적 파일을 빌드해 배포하므로 `web/dist/`를 커밋할 필요는 없습니다. `robots.txt`를 적용하려면 호스트의 루트 경로 `/robots.txt`에서 제공하세요.

## 라이선스

코드는 [MIT 라이선스](LICENSE)로 제공됩니다. 편집하거나 변환하는 테마와 이미지는 각각의 이용 조건을 따릅니다. 권리자가 허용한 범위에서 사용하거나 공유하세요.
