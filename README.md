# ktheme2bwctheme

iOS 카카오톡 테마(`.ktheme`)를 BeWITH Chat 테마(`.bwctheme`)로 변환하는 macOS·Windows용 Python 도구입니다. 변환 결과는 로컬에 저장됩니다.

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
