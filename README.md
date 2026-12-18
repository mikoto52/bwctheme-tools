# ktheme2bwctheme

iOS 카카오톡 테마(`.ktheme`)를 BeWITH Chat 테마(`.bwctheme`)로 변환하는 Python CLI입니다. 입력 파일을 읽어 변환 결과를 로컬에 저장합니다.

## 실행 환경

Python 3.6 이상이 필요합니다. Python 표준 라이브러리만 사용하므로 별도로 설치할 패키지는 없습니다.

## 사용법

```sh
python3 ktheme_to_bwctheme.py input.ktheme output.bwctheme
```

Windows에서 Python Launcher를 사용한다면 `python3` 대신 `py -3`을 사용하세요. 출력에는 새 파일명을 지정하세요. 변환한 `.bwctheme` 파일을 BeWITH Chat에서 가져올 수 있습니다.

변환 보고서에는 복사한 이미지, 매핑하지 않은 파일과 CSS 속성, 경고가 JSON으로 표시됩니다. 파일로 저장하려면 다음과 같이 실행하세요.

```sh
python3 ktheme_to_bwctheme.py input.ktheme output.bwctheme > mapping-report.json
```

## 변환 범위

채팅방과 목록 배경, 말풍선, 기본 프로필, 친구·채팅·설정 탭 아이콘, 잠금 화면을 지원합니다. 원본에 있는 지원 항목을 변환하며, 일부 색상과 레이아웃은 BeWITH Chat에서 다르게 표시될 수 있습니다.

## 테마 이용 및 라이선스

테마의 이용 조건을 확인하고, 권리자가 허용한 경우에만 원본 테마, 변환본 또는 포함 이미지를 공유하거나 재배포하세요.

이 스크립트는 [MIT 라이선스](LICENSE)로 제공됩니다. 변환에 사용하는 테마와 그 안의 이미지에는 각 권리자의 이용 조건이 적용됩니다.
