#!/bin/sh
set -eu
valid(){ printf '%s' "$1" | grep -Eq '^[A-Za-z0-9._~-]{16,128}$'; }
valid "${MYSQL_APP_PASSWORD:-}" || { echo 'MYSQL_APP_PASSWORD inválida'; exit 1; }
valid "${MYSQL_MIGRATOR_PASSWORD:-}" || { echo 'MYSQL_MIGRATOR_PASSWORD inválida'; exit 1; }
mysql -hmysql -uroot -p"$MYSQL_ROOT_PASSWORD" <<SQL
CREATE USER IF NOT EXISTS 'ki_sabor_app'@'%' IDENTIFIED BY '${MYSQL_APP_PASSWORD}';
ALTER USER 'ki_sabor_app'@'%' IDENTIFIED BY '${MYSQL_APP_PASSWORD}';
CREATE USER IF NOT EXISTS 'ki_sabor_migrator'@'%' IDENTIFIED BY '${MYSQL_MIGRATOR_PASSWORD}';
ALTER USER 'ki_sabor_migrator'@'%' IDENTIFIED BY '${MYSQL_MIGRATOR_PASSWORD}';
REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'ki_sabor_app'@'%';
REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'ki_sabor_migrator'@'%';
GRANT SELECT,INSERT,UPDATE,DELETE ON ki_sabor.* TO 'ki_sabor_app'@'%';
GRANT SELECT,INSERT,UPDATE,DELETE,CREATE,ALTER,DROP,INDEX,REFERENCES ON ki_sabor.* TO 'ki_sabor_migrator'@'%';
FLUSH PRIVILEGES;
SQL
