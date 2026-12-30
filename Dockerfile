# Static site served by nginx. The only build step is stamp.sh, which gives every version its own addresses.
# Every folder the site serves must be copied here AND listed in .github/workflows/deploy_vm.yml.
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY index.html stamp.sh /src/
COPY gia-lap /src/gia-lap
COPY bai-hoc /src/bai-hoc
COPY css /src/css
COPY js /src/js
COPY lessons /src/lessons
COPY vendor /src/vendor
COPY assets /src/assets
RUN sh /src/stamp.sh /src /usr/share/nginx/html && rm -rf /src
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD wget -q --spider http://127.0.0.1/ || exit 1
