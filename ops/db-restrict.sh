#!/bin/sh
set -eu
mysql -hmysql -uroot -p"$MYSQL_ROOT_PASSWORD" <<'SQL'
REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'ki_sabor_app'@'%';
REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'ki_sabor_migrator'@'%';
GRANT SELECT,INSERT,UPDATE,DELETE ON ki_sabor.* TO 'ki_sabor_app'@'%';
FLUSH PRIVILEGES;
SQL
