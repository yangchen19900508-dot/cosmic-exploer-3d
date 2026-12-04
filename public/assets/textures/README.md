# 自定义行星高清贴图目录 (`public/assets/textures/`)

将高清行星贴图（Equirectangular 全景投影，推荐 2048x1024 JPG/WebP）放入本目录，程序启动时会自动优先加载并无缝替换默认的程序化纹理：

- `mercury.jpg` - 水星表面
- `venus.jpg` - 金星云层
- `earth.jpg` - 地球地表
- `earth_clouds.png` - 地球透明云层
- `moon.jpg` - 月球表面
- `mars.jpg` - 火星表面
- `jupiter.jpg` - 木星大气条纹
- `saturn.jpg` - 土星大气条纹
- `saturn_ring.png` - 土星光环贴图
- `uranus.jpg` - 天王星表面
- `neptune.jpg` - 海王星表面

无文件时会自动使用内置的高精度程序化纹理与 GLSL 着色器。
