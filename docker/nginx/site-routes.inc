client_max_body_size 4m;

location ~ ^/(api|admin|static)(/|$) {
    proxy_pass http://django_backend;
    proxy_set_header Host $http_host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}

location / {
    try_files $uri $uri/ /index.html;
}
