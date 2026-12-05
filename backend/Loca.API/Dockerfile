# Образ API. Контекст збірки — тека backend/ (див. docker-compose.prod.yml)
FROM mcr.microsoft.com/dotnet/sdk:10.0-alpine AS build
WORKDIR /src

# Спершу лише csproj — шар із restore кешується, поки не змінились залежності
COPY Loca.API/Loca.API.csproj Loca.API/
RUN dotnet restore Loca.API/Loca.API.csproj

COPY Loca.API/ Loca.API/
RUN dotnet publish Loca.API/Loca.API.csproj -c Release -o /app --no-restore /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0-alpine AS runtime
WORKDIR /app
COPY --from=build /app .

ENV ASPNETCORE_URLS=http://+:8080 \
    ASPNETCORE_ENVIRONMENT=Production
EXPOSE 8080

# Не-root користувач з базового образу
USER $APP_UID

# wget є в alpine (busybox) — ним compose перевіряє /health/ready
ENTRYPOINT ["dotnet", "Loca.API.dll"]
