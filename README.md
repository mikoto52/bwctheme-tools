# ktheme2bwctheme

`*.ktheme` 파일를 BeWITH Chat 테마(`.bwctheme`)로 변환합니다. macOS·Windows용 Python 도구와 [브라우저 변환기](#브라우저-변환기)를 제공합니다.

## 실행 환경

Python 3.6 이상이 필요합니다. `requirements.txt`에는 `pip`로 설치할 패키지가 없습니다. GUI를 사용하려면 Python에 Tkinter가 포함되어 있어야 합니다.

- **macOS Homebrew**에서 `_tkinter`를 찾을 수 없다면 Python 버전에 맞는 `python-tk`를 설치하세요. Python 3.15는 `brew install python-tk@3.15`로 설치하고 `python3.15 -m tkinter`로 확인할 수 있습니다.
- **Windows**에서 Tkinter가 빠져 있다면 Python 설치 관리자의 **tcl/tk and IDLE** 구성 요소를 설치하고 `py -3 -m tkinter`로 확인하세요.

## GUI로 변환

| 운영체제 | 실행 명령 |
| --- | --- |
| macOS | `python3 ktheme2bwctheme.py` |
| Windows | `py -3 ktheme2bwctheme.py` |

**파일 선택**으로 `.ktheme`을 고른 뒤 **변환 및 저장**을 누르고 새 파일명을 지정하세요. 저장된 `.bwctheme` 파일을 BeWITH Chat에서 가져올 수 있습니다.

## 명령줄에서 변환

```sh
python3 ktheme2bwctheme.py input.ktheme output.bwctheme
```

Windows에서 Python Launcher를 사용한다면 `python3` 대신 `py -3`을 사용하세요. 출력에는 새 파일명을 지정하세요. 변환한 `.bwctheme` 파일을 BeWITH Chat에서 가져올 수 있습니다.

변환 보고서에는 복사한 이미지, 매핑하지 않은 파일과 CSS 속성, 경고가 JSON으로 표시됩니다. 파일로 저장하려면 다음과 같이 실행하세요.

```sh
python3 ktheme2bwctheme.py input.ktheme output.bwctheme > mapping-report.json
```

## 변환 범위

채팅방과 목록 배경, 말풍선, 기본 프로필, 친구·채팅·설정 탭 아이콘, 잠금 화면을 지원합니다. 원본에 있는 지원 항목을 변환하며, 일부 색상과 레이아웃은 BeWITH Chat에서 다르게 표시될 수 있습니다.

## 테마 이용 및 라이선스

테마의 이용 조건을 확인하고, 권리자가 허용한 경우에만 원본 테마, 변환본 또는 포함 이미지를 공유하거나 재배포하세요.

이 스크립트는 [MIT 라이선스](LICENSE)로 제공됩니다. 변환에 사용하는 테마와 그 안의 이미지에는 각 권리자의 이용 조건이 적용됩니다.

## 브라우저 변환기

서비스가 테마 저작물을 수신하거나 보관하는 데 따른 위험을 줄이기 위해, 원본과 변환본은 브라우저 안에서만 처리합니다. 정적 호스팅은 변환기 페이지와 실행 파일만 제공합니다. 변환한 `.bwctheme`과 JSON 보고서는 각자의 기기에 내려받을 수 있습니다.

빌드에는 Node.js 22.2 이상이 필요합니다.

```sh
cd web
npm ci
npm run build
```

생성된 `web/dist/`의 내용물을 HTTPS를 지원하는 정적 호스팅에 올리세요. 하위 경로에 배포할 수 있으며, 호스팅 환경에 Node.js나 Python은 필요하지 않습니다. 로컬에서 확인하려면 `web/`에서 `npm start`를 실행하고 [http://127.0.0.1:3001](http://127.0.0.1:3001)에서 제작 도구를 열거나 [변환 도구](http://127.0.0.1:3001/converter.html)로 이동하세요.

빌드에 포함된 `robots.txt`는 호스트의 루트 경로(`/robots.txt`)에 있어야 크롤러가 읽을 수 있습니다. 하위 경로에 배포할 때도 루트에서 제공하세요. 이 설정은 지침을 따르는 크롤러에 적용됩니다.

모바일에서는 같은 HTTPS 주소를 열고 파일 앱에서 `.ktheme`을 선택하세요. 입력은 32 MiB, ZIP 항목은 4,096개, 압축 해제 크기는 128 MiB, CSS는 1 MiB까지 지원합니다.

### BeWITH Chat 테마 만들기

웹 화면의 **제작 도구**에서 새 `.bwctheme`을 만들거나 **가져오기**로 `*.ktheme`, 기존 `.bwctheme`, 작업 ZIP을 열 수 있습니다. `*.ktheme`은 편집 프로젝트로 변환되며, 경고와 JSON 변환 보고서를 확인할 수 있습니다. 기본 정보, 밝은·어두운 색상, 배경, 탭, 기본 프로필, PIN, 여덟 가지 말풍선 상태를 편집할 수 있습니다. 이미지나 말풍선 칸에 PNG를 직접 첨부할 수 있습니다. 파일명 끝의 `@2x`와 `@3x`로 배율을 지정하거나, 각 칸의 배율 옵션에서 골라 첨부하세요. 높은 배율 PNG로 빠진 낮은 배율 PNG를 만들 수도 있습니다.

- **작업 ZIP 저장**으로 설정, PNG, 미리보기 모드를 `.bwcproject.zip`에 저장합니다. **가져오기**로 다시 편집할 수 있습니다.
- **테마 만들기**는 파일 크기, 이미지 배율과 참조, 말풍선 가장자리 값을 검사한 뒤 앱에서 가져올 `.bwctheme`을 만듭니다.
- 친구·대화 목록, 대화방, 설정, 잠금, PC 시안에서 밝은 화면과 어두운 화면을 확인할 수 있습니다. 화면 요소를 누르면 관련 편집 항목으로 이동할 수 있습니다.

### GitHub Pages에 배포

기존 저장소의 **Settings → Pages → Build and deployment → Source**에서 **GitHub Actions**를 선택하세요. 웹 소스와 워크플로가 기본 브랜치에 올라가면 **Actions → Publish converter to GitHub Pages → Run workflow**에서 직접 실행할 수 있습니다.

워크플로가 `web/dist/`를 새로 빌드해 배포합니다. 빌드 결과를 커밋할 필요는 없습니다. 기본 주소는 `https://<owner>.github.io/ktheme2bwctheme/`입니다. 이 주소에서 프로젝트의 `robots.txt`는 하위 경로에 배치되므로, 크롤러 설정은 호스트 루트에서 따로 제공해야 합니다.
