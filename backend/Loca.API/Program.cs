using Amazon.S3;
using Microsoft.AspNetCore.HttpOverrides;
using Loca.API.Data;
using Loca.API.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi;
using Microsoft.OpenApi.Models;
using System.Text;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Loca.API.Extensions;

var builder = WebApplication.CreateBuilder(args);

// Реєструємо базу даних у системі, вказуючи драйвер PostgreSQL та адресу підключення з файлу налаштувань.
builder.Services.AddDbContext<ApplicationDbContext>(options =>
    options.UseNpgsql(builder.Configuration.GetConnectionString("DefaultConnection")));

// Клієнт для роботи з MinIO зсередини (Docker: minio:9000) і окремий — для підпису посилань,
// які відкриває браузер (MinIO:PublicEndpoint). Без PublicEndpoint обидва дивляться на одну адресу.
builder.Services.AddSingleton<IAmazonS3>(_ =>
    MinioEndpoint.CreateClient(builder.Configuration, MinioEndpoint.Read(builder.Configuration)));
builder.Services.AddKeyedSingleton<IAmazonS3>(MinioEndpoint.PresignClientKey, (_, _) =>
    MinioEndpoint.CreateClient(builder.Configuration, MinioEndpoint.ReadPublic(builder.Configuration)));

builder.Services.AddControllers();

// Health checks: /health — процес живий, /health/ready — доступні PostgreSQL і MinIO
builder.Services.AddHealthChecks()
    .AddDbContextCheck<ApplicationDbContext>("postgres", tags: ["ready"])
    .AddCheck<MinioHealthCheck>("minio", tags: ["ready"]);
builder.Services.AddScoped<Loca.API.Interfaces.IStorageService>(sp => new MinioStorageService(
    sp.GetRequiredService<IAmazonS3>(),
    sp.GetRequiredKeyedService<IAmazonS3>(MinioEndpoint.PresignClientKey),
    sp.GetRequiredService<IConfiguration>()));
builder.Services.AddScoped<Loca.API.Interfaces.ITokenService, TokenService>();
builder.Services.AddScoped<Loca.API.Interfaces.IAudioMetadataReader, AudioMetadataReader>();
builder.Services.AddScoped<Loca.API.Interfaces.ITrackSyncService, TrackSyncService>();
builder.Services.AddScoped<Loca.API.Interfaces.ITrackDtoMapper, TrackDtoMapper>();
builder.Services.AddScoped<Microsoft.AspNetCore.Identity.IPasswordHasher<Loca.API.Models.User>,
    Microsoft.AspNetCore.Identity.PasswordHasher<Loca.API.Models.User>>();
builder.Services.AddScoped<Loca.API.Interfaces.IPasswordService, PasswordService>();
builder.Services.AddScoped<Loca.API.Interfaces.IRefreshTokenService, RefreshTokenService>();
builder.Services.AddSingleton(TimeProvider.System);

builder.Services.AddHttpClient<Loca.API.Interfaces.IGeocodingService, Loca.API.Services.NominatimGeocodingService>(client =>
{
    var baseUrl = builder.Configuration["Geocoding:Nominatim:BaseUrl"] ?? "https://nominatim.openstreetmap.org/";
    client.BaseAddress = new Uri(baseUrl);
    client.DefaultRequestHeaders.UserAgent.ParseAdd(
        builder.Configuration["Geocoding:Nominatim:UserAgent"] ?? "Loca/1.0 (contact: dev@loca.local)");
    client.DefaultRequestHeaders.AcceptLanguage.ParseAdd(
        builder.Configuration["Geocoding:Nominatim:AcceptLanguage"] ?? "en");
    client.Timeout = TimeSpan.FromSeconds(5);
});

builder.Services.AddCors(options =>
{
    options.AddPolicy("FrontendDevServer", policy =>
    {
        // Origin-и фронтенду з конфігу (Cors:AllowedOrigins); у Docker фронт і /api на одному origin
        var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()
                             ?? ["http://localhost:5173", "http://localhost:5174"];
        policy.WithOrigins(allowedOrigins)
            .AllowAnyHeader()
            .AllowAnyMethod();
    });
});

// Єдине джерело налаштувань JWT — секція "Jwt" (її ж читає TokenService)
const string placeholderJwtSecret = "CHANGE_ME_TO_A_LONG_RANDOM_SECRET";
var jwtIssuer = builder.Configuration["Jwt:Issuer"];
var jwtAudience = builder.Configuration["Jwt:Audience"];
var jwtSecret = builder.Configuration["Jwt:SecretKey"];

if (string.IsNullOrWhiteSpace(jwtIssuer) || string.IsNullOrWhiteSpace(jwtAudience) || string.IsNullOrWhiteSpace(jwtSecret))
    throw new InvalidOperationException("JWT configuration is missing (Jwt:Issuer, Jwt:Audience, Jwt:SecretKey).");

// Поза розробкою не стартуємо з дефолтним або коротким секретом — інакше токени можна підробити
if (!builder.Environment.IsDevelopment() &&
    (jwtSecret == placeholderJwtSecret || Encoding.UTF8.GetByteCount(jwtSecret) < 32))
{
    throw new InvalidOperationException(
        "Jwt:SecretKey must be set to a random value of at least 32 bytes outside Development " +
        "(dotnet user-secrets set \"Jwt:SecretKey\" \"<secret>\" or environment variable Jwt__SecretKey).");
}

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = jwtIssuer,
            ValidAudience = jwtAudience,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSecret)),
            ClockSkew = TimeSpan.FromMinutes(1),
        };
    });

builder.Services.AddAuthorization();

// Обмеження частоти запитів до входу/реєстрації — захист від перебору паролів
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("auth", httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 10,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0,
            }));
});

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(options =>
{
    options.SwaggerDoc("v1", new OpenApiInfo { Title = "Loca API", Version = "v1" });

    var bearerScheme = new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = SecuritySchemeType.Http,
        Scheme = "Bearer",
        BearerFormat = "JWT",
        In = ParameterLocation.Header,
        Description = "Enter 'Bearer {token}'",
    };

    options.AddSecurityDefinition("Bearer", bearerScheme);

    options.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        {
            new OpenApiSecurityScheme
            {
                Reference = new OpenApiReference
                {
                    Type = ReferenceType.SecurityScheme,
                    Id = "Bearer"
                }
            },
            new List<string>()
        }
    });
});

// За reverse proxy (nginx у Docker) справжній IP клієнта — у X-Forwarded-For. Без цього rate limit
// на /api/auth рахував би всіх користувачів як одну адресу проксі. Вмикаємо лише явно: інакше заголовок
// може підробити будь-хто.
var behindProxy = builder.Configuration.GetValue<bool>("ReverseProxy:Enabled");
if (behindProxy)
{
    builder.Services.Configure<ForwardedHeadersOptions>(options =>
    {
        options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
        // API доступне лише з мережі compose, тож довіряємо проксі в ній
        options.KnownIPNetworks.Clear();
        options.KnownProxies.Clear();
    });
}

var app = builder.Build();

if (behindProxy)
{
    app.UseForwardedHeaders();
}

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.UseCors("FrontendDevServer");
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

// Анонімні й без rate limit — їх опитують оркестратор і моніторинг
app.MapHealthChecks("/health", new HealthCheckOptions { Predicate = _ => false });
app.MapHealthChecks("/health/ready", new HealthCheckOptions
{
    Predicate = check => check.Tags.Contains("ready"),
    ResponseWriter = HealthCheckResponseWriter.WriteAsync,
});

// Застосовуємо міграції автоматично, щоб на чистій БД застосунок не падав.
await using (var migrationScope = app.Services.CreateAsyncScope())
{
    var db = migrationScope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
    var startupLogger = migrationScope.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger("Startup");
    try
    {
        if (db.Database.IsRelational())
            await db.Database.MigrateAsync();
    }
    catch (Exception ex)
    {
        startupLogger.LogError(ex, "Не вдалося застосувати міграції. Перевірте, чи запущено PostgreSQL (docker compose up -d).");
    }
}

// Ініціалізація бакета та сід-даних не повинна валити застосунок, якщо MinIO недоступний.
try
{
    await BucketInitializer.EnsureBucketExistsAsync(app.Services);
}
catch (Exception ex)
{
    app.Logger.LogWarning(ex, "Не вдалося ініціалізувати сховище MinIO. Перевірте, чи запущено MinIO (docker compose up -d).");
}

app.Run();
