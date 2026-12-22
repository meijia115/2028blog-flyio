#!/bin/sh
set -eu

DATA_ROOT="/data"
APP_ROOT="/var/www/html"
DEFAULTS_ROOT="/opt/sy-defaults"

# 确保持久化卷目录结构完整
mkdir -p \
  "${DATA_ROOT}/data" \
  "${DATA_ROOT}/uploads" \
  "${DATA_ROOT}/uploads/backup" \
  "${DATA_ROOT}/uploads/_private"

# 首次挂载空卷时补齐防护文件（不覆盖已有文件）
copy_if_missing() {
  src="$1"
  dst="$2"
  if [ -f "$src" ] && [ ! -e "$dst" ]; then
    cp -p "$src" "$dst"
  fi
}

copy_if_missing "${DEFAULTS_ROOT}/data/.htaccess" "${DATA_ROOT}/data/.htaccess"
copy_if_missing "${DEFAULTS_ROOT}/data/index.html" "${DATA_ROOT}/data/index.html"
copy_if_missing "${DEFAULTS_ROOT}/uploads/.htaccess" "${DATA_ROOT}/uploads/.htaccess"
copy_if_missing "${DEFAULTS_ROOT}/uploads/backup/.htaccess" "${DATA_ROOT}/uploads/backup/.htaccess"
copy_if_missing "${DEFAULTS_ROOT}/uploads/backup/index.html" "${DATA_ROOT}/uploads/backup/index.html"
copy_if_missing "${DEFAULTS_ROOT}/uploads/_private/.htaccess" "${DATA_ROOT}/uploads/_private/.htaccess"
copy_if_missing "${DEFAULTS_ROOT}/uploads/_private/index.html" "${DATA_ROOT}/uploads/_private/index.html"

# 将 /var/www/html/data 软链至持久化卷 /data/data
if [ ! -L "${APP_ROOT}/data" ]; then
  if [ -d "${APP_ROOT}/data" ]; then
    cp -an "${APP_ROOT}/data/." "${DATA_ROOT}/data/" 2>/dev/null || true
    rm -rf "${APP_ROOT}/data"
  fi
  ln -s "${DATA_ROOT}/data" "${APP_ROOT}/data"
fi

# 将 /var/www/html/uploads 软链至持久化卷 /data/uploads
if [ ! -L "${APP_ROOT}/uploads" ]; then
  if [ -d "${APP_ROOT}/uploads" ]; then
    cp -an "${APP_ROOT}/uploads/." "${DATA_ROOT}/uploads/" 2>/dev/null || true
    rm -rf "${APP_ROOT}/uploads"
  fi
  ln -s "${DATA_ROOT}/uploads" "${APP_ROOT}/uploads"
fi

# 持久化 config.php：若站点根目录残留实体 config.php 且卷内无配置，先迁移到 /data/config.php
if [ -f "${APP_ROOT}/config.php" ] && [ ! -L "${APP_ROOT}/config.php" ]; then
  if [ ! -f "${DATA_ROOT}/config.php" ]; then
    mv "${APP_ROOT}/config.php" "${DATA_ROOT}/config.php"
  else
    rm -f "${APP_ROOT}/config.php"
  fi
fi

# 确保权限正确（SY_CONFIG_PATH=/data/config.php 由 PHP 直接读写 /data/config.php）
chown -R www-data:www-data "${DATA_ROOT}"
chown www-data:www-data "${APP_ROOT}"

exec apache2-foreground
