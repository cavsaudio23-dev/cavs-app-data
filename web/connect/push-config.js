/* Firebase dự án cavs-connect (bản web). Thông tin công khai của app, không phải khóa bí mật. Dùng chung cho trang và sw.js */
self.CAVS_FIREBASE = {
  config: {
    apiKey: 'AIzaSyBdQG5g2Z1uGrTPCr6s_77QhL7F6_hXEAE',
    authDomain: 'cavs-connect.firebaseapp.com',
    projectId: 'cavs-connect',
    storageBucket: 'cavs-connect.firebasestorage.app',
    messagingSenderId: '188812189160',
    appId: '1:188812189160:web:cfbc79e6e612960686985d',
  },
  vapidKey: 'BJDxnqnlZM_GzF9wmonnrWSEAluAdH6YSLnVSIGCSCenw90xF8kLsGIcLNbWUTQg3KkIWJLiVSqbCa0jhdOBPdA',   // Web Push certificates › key pair (Firebase › Cloud Messaging). Trống = chưa bật thông báo trên web
  sdk: 'https://www.gstatic.com/firebasejs/10.12.2/',
};
