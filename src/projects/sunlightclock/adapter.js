import { compileSources } from "../../cpp/compile.js?v=20261202";
import { createSession } from "../../cpp/interpreter.js?v=20261202";
import { MatrixProject } from "../project.js?v=20261202";
import { sunlightArgv } from "./argv.js?v=20261202";
import { SUNLIGHT_ENTRIES, loadSunlightFiles } from "./load.js?v=20261202";

const DESCRIPTION = "Sunlight clock: a sky that follows the real sun and moon over Melbourne, sunrise, clouds and birds by day, sunset, stars and moon phases at night";
const SHOWS = "HH:MM in Australia/Melbourne, redrawn every frame. ?demo=1 plays that day from midnight; speed=N is simulated minutes per real second.";

export class SunlightClockProject extends MatrixProject
{
    constructor()
    {
        super({
            id: "sunlightclock",
            title: "Sunlight Clock",
            description: DESCRIPTION,
            repo: "https://github.com/clogwog/sunlightclock",
            shows: SHOWS,
            thumb: "css/thumbs/sunlightclock.png"
        });
    }

    argvFor(search)
    {
        return sunlightArgv(search);
    }

    async start(host)
    {
        const files = await loadSunlightFiles();
        const program = compileSources(files, SUNLIGHT_ENTRIES);
        const argv = host.argv || ["sunlightclock"];
        const session = createSession(program, {
            clock: host.clock,
            files,
            argc: host.argc == null ? argv.length : host.argc,
            argv
        });
        let timer = 0;
        let stopped = false;

        const tick = function ()
        {
            if (stopped)
            {
                return;
            }
            if (host.paused && host.paused())
            {
                timer = host.schedule(tick);
                return;
            }
            try
            {
                const now = host.clock.now();
                const drawn = session.step(now);
                if (drawn.frame)
                {
                    host.onFrame(drawn.frame, {
                        projectId: "sunlightclock",
                        brightness: drawn.frame.brightness
                    });
                }
                if (drawn.done)
                {
                    stopped = true;
                    if (host.onDone)
                    {
                        host.onDone();
                    }
                    return;
                }
                // usleep(25000) publishes the same frame again. Drain it so the
                // next tick starts a new sky, including the starfield step.
                const paced = session.step(now);
                if (paced.done)
                {
                    stopped = true;
                    if (host.onDone)
                    {
                        host.onDone();
                    }
                    return;
                }
            }
            catch (error)
            {
                stopped = true;
                if (host.onError)
                {
                    host.onError(error);
                }
                return;
            }
            timer = host.schedule(tick);
        };

        timer = host.schedule(tick);

        return {
            stop()
            {
                stopped = true;
                if (timer && host.cancel)
                {
                    host.cancel(timer);
                }
            }
        };
    }
}

export const sunlightClockProject = new SunlightClockProject();
