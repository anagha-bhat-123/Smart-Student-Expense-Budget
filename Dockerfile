
FROM eclipse-temurin:21-jdk

WORKDIR /app

COPY backend ./backend

RUN javac backend/*.java

CMD ["java", "backend.Main"]
