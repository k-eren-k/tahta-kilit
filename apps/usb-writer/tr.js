export const tr = {
  usage: [
    'Kullanım:',
    '  node usb-writer/writer.js drives',
    '  node usb-writer/writer.js issue --api URL --user KULLANICI --pass PAROLA --teacher OGRETMEN --target BELLEK_YOLU [--serial SERI_NO] [--days 30] [--minutes 480]',
    '  node usb-writer/writer.js list --api URL --user KULLANICI --pass PAROLA',
    '  node usb-writer/writer.js revoke JTI --api URL --user KULLANICI --pass PAROLA',
  ].join('\n'),
  noDrives: 'Takılı USB bellek bulunamadı.',
  missingOption: (name) => `Eksik seçenek: --${name}`,
  teacherNotFound: 'Öğretmen bulunamadı.',
  serialNotFound: 'Belleğin seri numarası okunamadı. --serial ile elle girin.',
  mustChangePassword: 'Önce yönetici uygulamasından parolanızı değiştirin.',
  written: (file) => `Anahtar yazıldı ve doğrulandı: ${file}`,
  verifyFailed: 'Yazılan dosya doğrulanamadı. Belleği kontrol edip tekrar deneyin.',
  revoked: 'Anahtar iptal edildi.',
  failed: (message) => `Hata: ${message}`,
};
