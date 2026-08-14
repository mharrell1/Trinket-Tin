FROM nginx:alpine

WORKDIR /usr/share/nginx/html

# Copy all static application assets
COPY . /usr/share/nginx/html

# Copy custom nginx configuration for Cloud Run port 8080 and PWA headers
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 8080

CMD ["nginx", "-g", "daemon off;"]
