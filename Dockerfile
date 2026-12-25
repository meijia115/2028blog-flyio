FROM php:8.3-apache

# 安装扩展依赖并编译启用 PHP 扩展（适配虚拟主机与 Fly.io SQLite 持久化部署）
RUN set -eux; \
    apt-get update; \
    apt-get install -y --no-install-recommends \
        libfreetype6-dev \
        libjpeg62-turbo-dev \
        libpng-dev \
        libwebp-dev \
        libzip-dev \
        libsqlite3-dev \
    ; \
    docker-php-ext-configure gd --with-freetype --with-jpeg --with-webp; \
    docker-php-ext-install -j"$(nproc)" \
        pdo_sqlite \
        pdo_mysql \
        gd \
        exif \
        zip \
        opcache \
    ; \
    rm -rf /var/lib/apt/lists/*

# 启用 Apache 模块并允许站点 .htaccess 生效
RUN set -eux; \
    a2enmod rewrite deflate expires headers; \
    { \
        echo '<Directory /var/www/html>'; \
        echo '    Options -Indexes +FollowSymLinks'; \
        echo '    AllowOverride All'; \
        echo '    Require all granted'; \
        echo '</Directory>'; \
        echo 'SetEnv SY_CONFIG_PATH /data/config.php'; \
        echo '<IfModule mod_deflate.c>'; \
        echo '    AddOutputFilterByType DEFLATE text/html text/plain text/xml text/css text/javascript application/javascript application/json application/xml image/svg+xml'; \
        echo '</IfModule>'; \
    } > /etc/apache2/conf-available/suiyue-blog.conf; \
    { \
        echo '<IfModule mpm_prefork_module>'; \
        echo '    StartServers             2'; \
        echo '    MinSpareServers          2'; \
        echo '    MaxSpareServers          4'; \
        echo '    MaxRequestWorkers        10'; \
        echo '    MaxConnectionsPerChild   500'; \
        echo '</IfModule>'; \
    } > /etc/apache2/conf-available/suiyue-mpm.conf; \
    a2enconf suiyue-blog suiyue-mpm

# PHP 运行时与 OPcache 配置（适配 Fly.io 256MB 内存容器）
RUN { \
        echo 'upload_max_filesize = 64M'; \
        echo 'post_max_size = 64M'; \
        echo 'memory_limit = 128M'; \
        echo 'max_execution_time = 60'; \
        echo 'expose_php = Off'; \
        echo 'opcache.enable = 1'; \
        echo 'opcache.enable_cli = 0'; \
        echo 'opcache.memory_consumption = 64'; \
        echo 'opcache.interned_strings_buffer = 8'; \
        echo 'opcache.max_accelerated_files = 4000'; \
        echo 'opcache.validate_timestamps = 0'; \
        echo 'opcache.save_comments = 1'; \
    } > /usr/local/etc/php/conf.d/suiyue-blog.ini

ENV SY_CONFIG_PATH=/data/config.php

WORKDIR /var/www/html

# 复制站点代码（非运行时文件已由 .dockerignore 排除）
COPY --chown=www-data:www-data . /var/www/html/
RUN rm -rf /var/www/html/docker

# 保存 data/ 与 uploads/ 默认防护文件，供首次挂载空卷时初始化
RUN set -eux; \
    mkdir -p /opt/sy-defaults/data /opt/sy-defaults/uploads; \
    if [ -d /var/www/html/data ]; then cp -a /var/www/html/data/. /opt/sy-defaults/data/; fi; \
    if [ -d /var/www/html/uploads ]; then cp -a /var/www/html/uploads/. /opt/sy-defaults/uploads/; fi; \
    chown -R www-data:www-data /var/www/html

COPY docker/entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod 0755 /usr/local/bin/entrypoint.sh

EXPOSE 80

ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
