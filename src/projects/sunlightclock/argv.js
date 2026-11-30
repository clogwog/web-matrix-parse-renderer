export function sunlightArgv(search)
{
    const params = new URLSearchParams(search || "");
    if (!demoEnabled(params.get("demo")))
    {
        return ["sunlightclock"];
    }
    return ["sunlightclock", "--demo", "--demo-speed", String(demoSpeed(params.get("speed")))];
}

function demoEnabled(raw)
{
    if (raw == null)
    {
        return false;
    }
    const text = String(raw).trim().toLowerCase();
    return text === "1" || text === "true" || text === "yes" || text === "on";
}

function demoSpeed(raw)
{
    if (raw == null)
    {
        return 60;
    }
    const text = String(raw).trim();
    if (!/^\d+$/.test(text))
    {
        return 60;
    }
    const speed = Number(text);
    if (speed < 1)
    {
        return 60;
    }
    if (speed > 1440)
    {
        return 1440;
    }
    return speed;
}
