<?php
/*
 * KHÔNG BẮT BUỘC. Mặc định app dùng SQLite (file data/app.sqlite) và chạy ngay.
 * Nếu muốn dùng MySQL của Hostinger: đổi tên file này thành config.php rồi điền thông tin
 * lấy ở hPanel > Databases > MySQL Databases.
 */
return [
    'driver'     => 'mysql',          // 'sqlite' hoặc 'mysql'
    'mysql_host' => 'localhost',
    'mysql_db'   => 'u123456789_hoclieu',
    'mysql_user' => 'u123456789_admin',
    'mysql_pass' => 'mat-khau-cua-ban',
    // Có thể đặt file SQLite ra ngoài public_html cho an toàn hơn, ví dụ:
    // 'driver' => 'sqlite', 'sqlite_path' => '/home/u123456789/hoclieu-data/app.sqlite',
];
