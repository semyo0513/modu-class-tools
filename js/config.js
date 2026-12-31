/* 바꿀 값은 여기 한 곳에 모은다. */
window.CONFIG = {
  VERSION: '2.0.0',
  // Apps Script 웹 앱 주소(…/exec). 로컬 확인 때는 같은 주소의 흉내 서버를 쓴다.
  GAS_URL: location.hostname === 'localhost' ? '/api' : 'https://script.google.com/macros/s/AKfycbxo6EnWQ86et07opxlN6cLixs6GdDHvQKTbplUDLsjD-1hw9nISE6-GyJ8HJjdkYOB3/exec',
  SYNC_DELAY: 3000,   // 바뀐 뒤 계정에 저장하기까지 기다리는 시간(ms)
  TIMEOUT: 30000
};
