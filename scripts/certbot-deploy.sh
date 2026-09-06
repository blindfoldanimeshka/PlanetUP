#!/bin/sh
cp /opt/planetup/docker/nginx.443.conf /opt/planetup/docker/nginx.conf
docker exec planetup-nginx-1 nginx -s reload
