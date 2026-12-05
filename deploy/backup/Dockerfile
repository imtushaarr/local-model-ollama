FROM postgres:17-alpine
RUN apk add --no-cache gnupg
COPY --chmod=755 backup.sh restore.sh run.sh /usr/local/bin/
# The postgres image would start a database; this one only runs the schedule.
ENTRYPOINT []
CMD ["run.sh"]
