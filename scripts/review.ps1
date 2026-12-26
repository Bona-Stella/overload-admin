param(
    # Checkout that owns the reviewed server code. Other checkouts may belong to parallel work.
    [Parameter(Mandatory)][string]$Server,
    [switch]$Worker
)
$ErrorActionPreference = 'Stop'
$Server = (Resolve-Path -LiteralPath $Server).Path
if (!(Test-Path -LiteralPath (Join-Path $Server 'gradlew.bat'))) { throw 'Server must be an overload-server checkout' }
$directory = Join-Path $PSScriptRoot '..\.review'
New-Item -ItemType Directory -Force $directory | Out-Null
$directory = (Resolve-Path $directory).Path
$config = Join-Path $directory 'review.properties'
function New-Key { [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32)) }
if (!(Test-Path -LiteralPath $config)) {
    $password = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
    @("dbPassword=$password", "otpKey=$(New-Key)", "aesKey=$(New-Key)", "searchKey=$(New-Key)", "shareKey=$(New-Key)") | Set-Content -LiteralPath $config -Encoding ascii
}
$password = ((Get-Content -LiteralPath $config | Where-Object { $_.StartsWith('dbPassword=') }) -split '=',2)[1]
$container = 'overload-admin-review'
$existing = docker ps -a --filter "name=^/$container$" --format '{{.Names}}'
if ($LASTEXITCODE -ne 0) { throw 'Docker is unavailable' }
if (!$existing) {
    $env:POSTGRES_PASSWORD = $password
    docker run -d --name $container --label 'com.overload.purpose=admin-review' -p 127.0.0.1:15490:5432 -e POSTGRES_USER=overload_admin_review -e POSTGRES_DB=overload_admin_review -e POSTGRES_PASSWORD postgres:18.7-alpine | Out-Null
    Remove-Item Env:POSTGRES_PASSWORD
    if ($LASTEXITCODE -ne 0) { throw 'Could not create isolated database' }
} else {
    $purpose = docker inspect --format '{{index .Config.Labels "com.overload.purpose"}}' $container
    if ($purpose -ne 'admin-review') { throw 'Existing container does not belong to admin review' }
    docker start $container | Out-Null
}
for ($i=0; $i -lt 30; $i++) {
    docker exec $container pg_isready -U overload_admin_review -d overload_admin_review | Out-Null
    if ($LASTEXITCODE -eq 0) { break }
    Start-Sleep -Seconds 1
}
if ($LASTEXITCODE -ne 0) { throw 'Isolated database did not become ready' }
$env:ADMIN_BOOTSTRAP_JDBC_URL = 'jdbc:postgresql://127.0.0.1:15490/overload_admin_review'
$env:ADMIN_BOOTSTRAP_DB_USER = 'overload_admin_review'
$env:ADMIN_BOOTSTRAP_DB_PASSWORD = $password
if (!$Worker) {
    try {
        $policy=Invoke-RestMethod 'http://127.0.0.1:4175/api/v1/app-version' -TimeoutSec 3
        $env:ADMIN_REVIEW_PWA_LATEST=$policy.latestVersion
        $env:ADMIN_REVIEW_PWA_MINIMUM=$policy.minimumSupportedVersion
    } catch {
        $pwaPackage = Join-Path $PSScriptRoot '..\..\overload-pwa\package.json'
        $env:ADMIN_REVIEW_PWA_LATEST=(Get-Content -Raw -LiteralPath $pwaPackage | ConvertFrom-Json).version
        if (!$env:ADMIN_REVIEW_PWA_MINIMUM) { $env:ADMIN_REVIEW_PWA_MINIMUM='0.13.0' }
    }
}
$task=if ($Worker) { 'adminReviewDemoWorker' } else { 'adminReview' }
Push-Location $Server
try {
    & .\gradlew.bat $task --offline --console=plain ("--args=" + [char]34 + $directory + [char]34)
} finally {
    Pop-Location
    Remove-Item Env:ADMIN_BOOTSTRAP_DB_PASSWORD -ErrorAction SilentlyContinue
}

