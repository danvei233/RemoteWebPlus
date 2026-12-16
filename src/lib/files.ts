export const nav = [
  ['快速访问', 'star'],
  ['桌面', 'pc'],
  ['下载', 'cloud'],
  ['文档', 'document-text'],
  ['图片', 'image'],
  ['Backups', 'folder'],
  ['Projects', 'folder'],
  ['Templates', 'folder'],
  ['vhd', 'folder'],
  ['此电脑', 'laptop'],
  ['本地磁盘 (C:)', 'drive'],
  ['数据 (D:)', 'drive'],
  ['归档 (E:)', 'drive'],
  ['备份 (F:)', 'drive'],
  ['网络', 'globe'],
  ['DEMO-PC', 'pc'],
  ['DEMO-NAS', 'pc'],
  ['DEMO-LAB', 'pc'],
]
export function file(
  name: string,
  kind = '文本文档',
  icon = 'document-text',
  size = '1 KB',
  date = '2026/04/01 09:00',
) {
  return { name, kind, icon, size, date }
}
// Synthetic entries for local selection, drag and scroll exercises.
const vhd = [
  file('README.txt'),
  file('example-config.json', 'JSON 文件'),
  file('images.csv', 'CSV 文件'),
  file('Demo-Setup.exe', '应用程序', 'apps', '2,048 KB'),
]
const archiveSystems = [
  'demo-desktop',
  'demo-server',
  'demo-backup',
  'demo-sandbox',
  'ubuntu20.04',
  'ubuntu22.04',
  'ubuntu24.04',
  'debian12.5',
  'windows10',
  'windows11',
  'windows2022',
  'windows2025-core',
  'almalinux8',
  'almalinux9',
  'almalinux10',
  'alpine3.20',
  'alpine3.21',
  'archlinux',
  'centos-stream9',
  'centos-stream10',
  'debian10',
  'debian11',
  'debian12',
  'debian13',
  'fedora40',
  'fedora41',
  'fedora42',
  'freebsd14',
  'kali-linux',
  'linuxmint22',
  'opensuse15.6',
  'oraclelinux9',
  'rockylinux8',
  'rockylinux9',
  'rockylinux10',
  'ubuntu18.04',
  'ubuntu22.04-server',
  'ubuntu24.10',
  'ubuntu25.04',
  'windows10-ltsc',
  'windows11-24h2',
  'windows2016',
  'windows2019',
  'windows2025',
  'winpe',
  'wsl-debian',
  'wsl-ubuntu',
]
archiveSystems.forEach((system, i) => {
  const date =
    '2026/' +
    (1 + Math.floor(i / 4)) +
    '/' +
    (10 + (i % 13)) +
    ' 12:' +
    String(11 + i)
  vhd.push(
    file(
      system + '.vhdx',
      '硬盘映像文件',
      'drive',
      ((i + 3) * 195584).toLocaleString('en-US') + ' KB',
      date,
    ),
    file(
      system + '.vhdx.meta.json',
      'JSON 文件',
      'document-text',
      '1 KB',
      date,
    ),
  )
})
export function folder(n: string) {
  return file(n, '文件夹', 'folder', '')
}
export function fileSystem(): Record<string, ReturnType<typeof file>[]> {
  return {
    vhd: vhd.map((f) => ({ ...f })),
    此电脑: nav.slice(10, 14).map(([n]) => file(n, '本地磁盘', 'drive', '')),
    '本地磁盘 (C:)': [
      'Program Files',
      'Users',
      'Windows',
      'Backups',
      'Projects',
      'Templates',
      'vhd',
    ].map(folder),
    快速访问: nav.slice(1, 9).map(([n]) => folder(n)),
    网络: nav.slice(15).map(([n]) => folder(n)),
    下载: vhd.filter((f) => f.name.endsWith('.exe')),
    桌面: [folder('vhd'), file('说明.txt')],
    文档: [file('说明.txt')],
    图片: [file('Windows.jpg', 'JPG 文件', 'image', '165 KB')],
  }
}
