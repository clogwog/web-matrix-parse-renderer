import { VirtualMatrix } from "../matrix/virtual-matrix.js?v=20261202";
import { localParts } from "../matrix/clock.js?v=20261202";
import { drawBdfText, parseBdf } from "../matrix/bdf.js?v=20261202";

const HOST_STRUCTS = new Map([
    ["timeval", [
        { name: "tv_sec", typeName: "long" },
        { name: "tv_usec", typeName: "long" }
    ]],
    ["tm", [
        { name: "tm_sec", typeName: "int" },
        { name: "tm_min", typeName: "int" },
        { name: "tm_hour", typeName: "int" },
        { name: "tm_mday", typeName: "int" },
        { name: "tm_mon", typeName: "int" },
        { name: "tm_year", typeName: "int" },
        { name: "tm_wday", typeName: "int" }
    ]],
    ["RGBMatrix::Options", [
        { name: "hardware_mapping", typeName: "string" },
        { name: "rows", typeName: "int" },
        { name: "cols", typeName: "int" },
        { name: "chain_length", typeName: "int" },
        { name: "parallel", typeName: "int" },
        { name: "disable_hardware_pulsing", typeName: "bool" },
        { name: "show_refresh_rate", typeName: "bool" },
        { name: "brightness", typeName: "int" },
        { name: "pwm_bits", typeName: "int" },
        { name: "pwm_lsb_nanoseconds", typeName: "int" },
        { name: "scan_mode", typeName: "int" },
        { name: "row_address_type", typeName: "int" },
        { name: "multiplexing", typeName: "int" }
    ]]
]);

function defaultField(typeName)
{
    if (typeName === "bool")
    {
        return false;
    }
    if (typeName === "string")
    {
        return "";
    }
    if (typeName === "float" || typeName === "double")
    {
        return { __float: true, v: 0 };
    }
    return 0;
}

const ZERO_ROW = {
    __zeroRow: true,
    length: 0
};

function num(value)
{
    if (value && value.__zeroRow)
    {
        return 0;
    }
    if (value && typeof value === "object" && value.__float)
    {
        return value.v;
    }
    if (typeof value === "boolean")
    {
        return value ? 1 : 0;
    }
    if (typeof value === "number")
    {
        return value;
    }
    if (value == null)
    {
        return 0;
    }
    return Number(value) || 0;
}

function streamChunk(value)
{
    if (value && value.__endl)
    {
        return "\n";
    }
    const text = stringText(value);
    if (text != null)
    {
        return text;
    }
    if (isFloat(value))
    {
        return String(value.v);
    }
    if (typeof value === "boolean")
    {
        return value ? "1" : "0";
    }
    return String(num(value));
}

function makeOStream()
{
    return {
        __ostream: true,
        text: ""
    };
}

function stringText(value)
{
    if (typeof value === "string")
    {
        return value;
    }
    if (value && value.__class === "string")
    {
        return value.s;
    }
    return null;
}

function isFloat(value)
{
    return !!(value && typeof value === "object" && value.__float);
}

function asFloat(value)
{
    return { __float: true, v: num(value) };
}

function isAddress(value)
{
    if (!value || typeof value !== "object" || value.__float)
    {
        return false;
    }
    if (value.__class === "string" || value.__ostream || value.__endl || value.__brace)
    {
        return false;
    }
    return !!(value.__ptr || value.__class || value.__fields || value.__struct || value.__matrix);
}

function pointerEqual(left, right)
{
    const leftNull = nullPointer(left);
    const rightNull = nullPointer(right);
    if (leftNull || rightNull)
    {
        return leftNull && rightNull;
    }
    const leftObj = left.__ptr ? left.lv.get() : left;
    const rightObj = right.__ptr ? right.lv.get() : right;
    if (left.__ptr && right.__ptr)
    {
        return left.lv === right.lv;
    }
    return leftObj === rightObj;
}

function nullPointer(value)
{
    if (value == null || value === 0 || value === false)
    {
        return true;
    }
    if (value.__ptr)
    {
        const target = value.lv.get();
        return target == null || target === 0;
    }
    return false;
}

function truthy(value)
{
    if (isFloat(value))
    {
        return value.v !== 0;
    }
    if (value && value.__zeroRow)
    {
        return false;
    }
    if (value && value.__ptr)
    {
        return true;
    }
    return !!value;
}

function applyBin(op, left, right)
{
    if (left && left.__iter && (op === "+" || op === "-"))
    {
        const step = op === "+" ? num(right) : -num(right);
        return { __iter: true, vec: left.vec, index: left.index + Math.trunc(step) };
    }
    const lf = isFloat(left);
    const rf = isFloat(right);
    const floating = lf || rf;
    const a = num(left);
    const b = num(right);
    if (op === "+")
    {
        const leftText = stringText(left);
        const rightText = stringText(right);
        if (leftText != null && rightText != null)
        {
            return makeString(leftText + rightText);
        }
        return floating ? asFloat(a + b) : a + b;
    }
    if (op === "-")
    {
        return floating ? asFloat(a - b) : a - b;
    }
    if (op === "*")
    {
        return floating ? asFloat(a * b) : a * b;
    }
    if (op === "/")
    {
        if (floating)
        {
            return asFloat(a / b);
        }
        return Math.trunc(a / b);
    }
    if (op === "%")
    {
        return Math.trunc(a % b);
    }
    if (op === "==" || op === "!=")
    {
        const leftText = stringText(left);
        const rightText = stringText(right);
        if (leftText != null && rightText != null)
        {
            const same = leftText === rightText;
            return op === "==" ? same : !same;
        }
        if (isAddress(left) || isAddress(right))
        {
            const same = pointerEqual(left, right);
            return op === "==" ? same : !same;
        }
        return op === "==" ? a === b : a !== b;
    }
    if (op === "<")
    {
        return a < b;
    }
    if (op === ">")
    {
        return a > b;
    }
    if (op === "<=")
    {
        return a <= b;
    }
    if (op === ">=")
    {
        return a >= b;
    }
    if (op === "|")
    {
        return (a | b) | 0;
    }
    if (op === "&")
    {
        return (a & b) | 0;
    }
    if (op === "^")
    {
        return (a ^ b) | 0;
    }
    if (op === "<<")
    {
        if (left && left.__ostream)
        {
            left.text += streamChunk(right);
            return left;
        }
        return a << b;
    }
    if (op === ">>")
    {
        return a >> b;
    }
    throw new Error("Unsupported operator " + op);
}

function castValue(typeName, value)
{
    const n = num(value);
    if (typeName === "float" || typeName === "double")
    {
        return asFloat(n);
    }
    if (typeName === "uint8_t")
    {
        let t = Math.trunc(n);
        if (t < 0)
        {
            t = 0;
        }
        if (t > 255)
        {
            t = 255;
        }
        return t;
    }
    if (typeName === "unsigned" || typeName === "unsigned int")
    {
        return Math.trunc(n) >>> 0;
    }
    return Math.trunc(n);
}

class Scope
{
    constructor(parent, kind, ctx)
    {
        this.parent = parent || null;
        this.kind = kind;
        this.ctx = ctx || (parent ? parent.ctx : null);
        this.vars = new Map();
        this.refs = new Map();
        this.thisObj = null;
        this.fn = null;
    }

    define(name, value)
    {
        this.vars.set(name, value);
    }

    defineRef(name, lv)
    {
        this.refs.set(name, lv);
    }

    get(name)
    {
        let scope = this;
        while (scope)
        {
            if (scope.refs.has(name))
            {
                return scope.refs.get(name).get();
            }
            if (scope.vars.has(name))
            {
                return scope.vars.get(name);
            }
            scope = scope.parent;
        }
        const fnScope = findFn(this);
        if (fnScope && fnScope.thisObj)
        {
            const obj = fnScope.thisObj;
            if (obj.__fields && Object.prototype.hasOwnProperty.call(obj.__fields, name))
            {
                return obj.__fields[name];
            }
            const method = lookupMethod(this.ctx, obj.__class, name);
            if (method)
            {
                return { __userFn: method, __this: obj };
            }
            const cls = this.ctx.classes.get(obj.__class);
            if (cls && cls.statics.has(name))
            {
                return cls.statics.get(name);
            }
        }
        if (this.ctx.functions.has(name))
        {
            const fn = this.ctx.functions.get(name);
            if (fn.__host)
            {
                return fn;
            }
            return { __userFn: fn, __this: null };
        }
        throw new ReferenceError("Unknown name '" + name + "' at line " + this.ctx.line);
    }

    lookupSlot(name)
    {
        let scope = this;
        while (scope)
        {
            if (scope.refs.has(name))
            {
                return scope.refs.get(name);
            }
            if (scope.vars.has(name))
            {
                const box = scope;
                return {
                    get()
                    {
                        return box.vars.get(name);
                    },
                    set(value)
                    {
                        box.vars.set(name, value);
                    }
                };
            }
            scope = scope.parent;
        }
        const fnScope = findFn(this);
        if (fnScope && fnScope.thisObj)
        {
            const obj = fnScope.thisObj;
            if (obj.__fields && Object.prototype.hasOwnProperty.call(obj.__fields, name))
            {
                return {
                    get()
                    {
                        return obj.__fields[name];
                    },
                    set(value)
                    {
                        obj.__fields[name] = value;
                    }
                };
            }
        }
        throw new ReferenceError("Cannot assign '" + name + "' at line " + this.ctx.line);
    }
}

function findFn(scope)
{
    let cursor = scope;
    while (cursor)
    {
        if (cursor.kind === "func")
        {
            return cursor;
        }
        cursor = cursor.parent;
    }
    return null;
}

function lookupMethod(ctx, className, name)
{
    const cls = ctx.classes.get(className);
    if (!cls)
    {
        return null;
    }
    return cls.methods.get(name) || null;
}

function textOf(value)
{
    if (value == null)
    {
        return "";
    }
    if (typeof value === "string")
    {
        return value;
    }
    if (value && value.__class === "string")
    {
        return value.s;
    }
    if (Array.isArray(value))
    {
        let out = "";
        for (let i = 0; i < value.length; i++)
        {
            if (typeof value[i] !== "number")
            {
                break;
            }
            const code = value[i] | 0;
            if (!code)
            {
                break;
            }
            out += String.fromCharCode(code & 255);
        }
        return out;
    }
    return String(value);
}

function isStringType(typeName)
{
    return typeName === "string" || typeName === "std::string";
}

function makeString(text)
{
    const obj = {
        __class: "string",
        s: text == null ? "" : String(text)
    };
    obj.c_str = function ()
    {
        return obj.s;
    };
    obj.length = function ()
    {
        return obj.s.length;
    };
    obj.insert = function (pos, count, ch)
    {
        const index = Math.max(0, Math.trunc(num(pos)));
        const copies = Math.max(0, Math.trunc(num(count)));
        const piece = String.fromCharCode(Math.trunc(num(ch)) & 255).repeat(copies);
        obj.s = obj.s.slice(0, index) + piece + obj.s.slice(index);
        return obj;
    };
    obj.substr = function (pos, count)
    {
        const start = Math.max(0, Math.trunc(num(pos)));
        if (count == null)
        {
            return makeString(obj.s.slice(start));
        }
        const length = Math.max(0, Math.trunc(num(count)));
        return makeString(obj.s.slice(start, start + length));
    };
    return obj;
}

function keepParamDefaults(previous, next)
{
    if (!previous || !previous.params || !next || !next.params)
    {
        return;
    }
    for (let i = 0; i < next.params.length && i < previous.params.length; i++)
    {
        if (next.params[i] && previous.params[i] && !next.params[i].default && previous.params[i].default)
        {
            next.params[i].default = previous.params[i].default;
        }
    }
}

const INTEGER_TYPES = new Set([
    "int",
    "char",
    "short",
    "long",
    "long long",
    "unsigned",
    "unsigned int",
    "signed",
    "uint8_t",
    "uint16_t",
    "uint32_t",
    "int8_t",
    "int16_t",
    "int32_t",
    "size_t",
    "time_t"
]);

function coerceParam(param, value)
{
    if (param && isStringType(param.typeName))
    {
        return makeString(textOf(value));
    }
    return coerceAssign(null, value);
}

function copyInstance(value)
{
    const obj = {
        __class: value.__class,
        __fields: {}
    };
    const fields = value.__fields || {};
    for (const key of Object.keys(fields))
    {
        obj.__fields[key] = copyField(fields[key]);
    }
    return obj;
}

function copyField(value)
{
    if (Array.isArray(value))
    {
        const out = new Array(value.length);
        for (let i = 0; i < value.length; i++)
        {
            out[i] = copyField(value[i]);
        }
        return out;
    }
    if (value && value.__fields && value.__class)
    {
        return copyInstance(value);
    }
    return value;
}

function fitDeclared(typeName, value)
{
    if (value && value.__fields && value.__class && typeName === value.__class)
    {
        return copyInstance(value);
    }
    if (value && (value.__struct || value.__class || value.__vector || value.__ptr || value.__brace || value.__iter))
    {
        return value;
    }
    if (typeName === "float" || typeName === "double")
    {
        return asFloat(num(value));
    }
    if (typeName === "bool")
    {
        return truthy(value);
    }
    if (INTEGER_TYPES.has(typeName))
    {
        return Math.trunc(num(value));
    }
    return value;
}

export function linkProgram(units)
{
    const classes = new Map();
    const functions = new Map();
    const globalVars = [];

    function registerClass(node)
    {
        let cls = classes.get(node.name);
        if (!cls)
        {
            cls = {
                name: node.name,
                fields: [],
                methods: new Map(),
                ctor: null,
                statics: new Map(),
                isPod: true
            };
            classes.set(node.name, cls);
        }
        for (const member of node.members)
        {
            if (member.kind === "vars")
            {
                for (const decl of member.decls)
                {
                    if (member.isStatic)
                    {
                        if (!cls.statics.has(decl.name))
                        {
                            cls.statics.set(decl.name, undefined);
                        }
                    }
                    else if (!cls.fields.some(function (field) { return field.name === decl.name; }))
                    {
                        cls.fields.push({
                            name: decl.name,
                            typeName: member.typeName,
                            pointer: decl.pointer || 0,
                            init: decl.init || null,
                            arrayDims: decl.arrayDims && decl.arrayDims.length ? decl.arrayDims : null
                        });
                    }
                }
            }
            else if (member.kind === "function")
            {
                cls.isPod = false;
                if (member.isConstructor || member.name === node.name)
                {
                    if (member.body || !cls.ctor)
                    {
                        cls.ctor = member;
                    }
                }
                else if (member.body || !cls.methods.has(member.name))
                {
                    cls.methods.set(member.name, member);
                }
            }
        }
        if (cls.methods.size || cls.ctor)
        {
            cls.isPod = false;
        }
    }

    function registerFunction(node)
    {
        if (node.className)
        {
            let cls = classes.get(node.className);
            if (!cls)
            {
                cls = {
                    name: node.className,
                    fields: [],
                    methods: new Map(),
                    ctor: null,
                    statics: new Map(),
                    isPod: false
                };
                classes.set(node.className, cls);
            }
            cls.isPod = false;
            if (node.isConstructor || node.name === node.className)
            {
                if (node.body || !cls.ctor)
                {
                    keepParamDefaults(cls.ctor, node);
                    cls.ctor = node;
                }
            }
            else if (node.body || !cls.methods.has(node.name))
            {
                keepParamDefaults(cls.methods.get(node.name), node);
                cls.methods.set(node.name, node);
            }
            return;
        }
        const prev = functions.get(node.name);
        if (!prev || (node.body && !prev.body))
        {
            functions.set(node.name, node);
        }
    }

    for (const unit of units)
    {
        for (const decl of unit.decls)
        {
            if (decl.kind === "class")
            {
                registerClass(decl);
            }
            else if (decl.kind === "function")
            {
                registerFunction(decl);
            }
            else if (decl.kind === "vars")
            {
                globalVars.push(decl);
            }
            else if (decl.kind === "enum")
            {
                globalVars.push(decl);
            }
        }
    }

    return { classes, functions, globalVars };
}

export function createSession(program, options)
{
    const opts = options || {};
    const ctx = {
        classes: program.classes,
        functions: new Map(program.functions),
        clock: opts.clock,
        now: opts.clock ? opts.clock.now() : Date.now(),
        files: opts.files || null,
        argc: opts.argc == null ? 1 : opts.argc,
        argv: opts.argv || ["pacmanclock"],
        line: 0,
        frameReady: false,
        pendingFrame: null,
        stmtCount: 0,
        stmtLimit: opts.stmtLimit || 4000000,
        randState: 1,
        matrix: null,
        lastError: null
    };

    const global = new Scope(null, "global", ctx);
    ctx.global = global;
    global.define("stderr", 2);
    global.define("stdout", 1);
    const endl = { __endl: true };
    global.define("cout", makeOStream());
    global.define("cerr", makeOStream());
    global.define("clog", makeOStream());
    global.define("std::cout", makeOStream());
    global.define("std::cerr", makeOStream());
    global.define("std::clog", makeOStream());
    global.define("endl", endl);
    global.define("std::endl", endl);
    installHosts(ctx);

    const generator = run(program, ctx, global);

    return {
        ctx,
        global,
        step(nowMs)
        {
            if (nowMs != null)
            {
                ctx.now = nowMs;
            }
            else if (ctx.clock)
            {
                ctx.now = ctx.clock.now();
            }
            else
            {
                ctx.now = Date.now();
            }
            const result = generator.next();
            if (result.done)
            {
                return { done: true, frame: ctx.pendingFrame };
            }
            return { done: false, frame: result.value };
        }
    };
}

function hostMillis(ctx)
{
    if (ctx.clock && ctx.clock.isFrozen())
    {
        return ctx.now;
    }
    const wall = Date.now();
    const frac = performance.now() % 1;
    return wall + frac;
}

function installHosts(ctx)
{
    function host(fn)
    {
        return { __host: true, __call: fn };
    }

    const rand = host(function ()
    {
        ctx.randState = (Math.imul(ctx.randState, 1103515245) + 12345) >>> 0;
        return (ctx.randState >>> 16) & 0x7fff;
    });
    const srand = host(function (_this, args)
    {
        ctx.randState = (num(args[0]) >>> 0) || 1;
        return 0;
    });
    const timeFn = host(function ()
    {
        return Math.floor(ctx.now / 1000);
    });
    const localtime = host(function ()
    {
        const parts = localParts(ctx.now);
        return {
            __struct: "tm",
            tm_sec: parts.sec,
            tm_min: parts.min,
            tm_hour: parts.hour,
            tm_mday: parts.mday,
            tm_mon: parts.mon,
            tm_year: parts.year,
            tm_wday: parts.wday
        };
    });
    const gettimeofday = host(function (_this, args)
    {
        const ptr = args[0];
        const target = ptr && ptr.__ptr ? ptr.lv.get() : ptr;
        if (!target || typeof target !== "object")
        {
            throw new Error("gettimeofday expects a timeval");
        }
        const ms = hostMillis(ctx);
        const sec = Math.floor(ms / 1000);
        let usec = Math.round((ms - sec * 1000) * 1000);
        if (usec < 0)
        {
            usec = 0;
        }
        if (usec > 999999)
        {
            usec = 999999;
        }
        target.tv_sec = sec;
        target.tv_usec = usec;
        return 0;
    });
    const difftime = host(function (_this, args)
    {
        return num(args[0]) - num(args[1]);
    });
    const memset = host(function (_this, args)
    {
        const dest = args[0] && args[0].__ptr ? args[0].lv.get() : args[0];
        const value = num(args[1]);
        fillValue(dest, value);
        return dest;
    });
    const sizeofFn = host(function (_this, args)
    {
        return roughSize(args[0]);
    });
    const absFn = host(function (_this, args)
    {
        const value = args[0];
        const n = Math.abs(num(value));
        return isFloat(value) ? asFloat(n) : n;
    });
    const maxFn = host(function (_this, args)
    {
        return num(args[0]) >= num(args[1]) ? args[0] : args[1];
    });
    const fmodf = host(function (_this, args)
    {
        return asFloat(num(args[0]) % num(args[1]));
    });
    const fabsf = host(function (_this, args)
    {
        return asFloat(Math.abs(num(args[0])));
    });
    const stoi = host(function (_this, args)
    {
        const raw = args[0];
        const text = raw && raw.s != null ? raw.s : String(raw);
        const parsed = parseInt(text, 10);
        if (Number.isNaN(parsed))
        {
            throw new Error("stoi failed");
        }
        return parsed;
    });
    const noop = host(function ()
    {
        return 0;
    });

    const table = {
        rand,
        srand,
        time: timeFn,
        localtime,
        gettimeofday,
        difftime,
        memset,
        sizeof: sizeofFn,
        abs: absFn,
        "std::abs": absFn,
        "std::max": maxFn,
        "std::stoi": stoi,
        "std::exp": host(function (_this, args)
        {
            return asFloat(Math.exp(num(args[0])));
        }),
        "std::to_string": host(function (_this, args)
        {
            const value = args[0];
            if (isFloat(value))
            {
                return makeString(String(value.v));
            }
            return makeString(String(Math.trunc(num(value))));
        }),
        to_string: host(function (_this, args)
        {
            const value = args[0];
            if (isFloat(value))
            {
                return makeString(String(value.v));
            }
            return makeString(String(Math.trunc(num(value))));
        }),
        strcpy: host(function (_this, args)
        {
            const dest = unwrap(args[0]);
            const text = textOf(args[1]);
            if (Array.isArray(dest))
            {
                let i = 0;
                for (; i < text.length && i < dest.length; i++)
                {
                    dest[i] = text.charCodeAt(i);
                }
                if (i < dest.length)
                {
                    dest[i] = 0;
                }
            }
            return dest;
        }),
        getuid: host(function ()
        {
            return 0;
        }),
        usleep: host(function ()
        {
            publishMatrixFrame(ctx);
            return 0;
        }),
        fmodf,
        fmod: host(function (_this, args)
        {
            const a = num(args[0]);
            const b = num(args[1]);
            if (!b)
            {
                return asFloat(0);
            }
            return asFloat(a - Math.trunc(a / b) * b);
        }),
        floor: host(function (_this, args)
        {
            return asFloat(Math.floor(num(args[0])));
        }),
        sinf: host(function (_this, args)
        {
            return asFloat(Math.sin(num(args[0])));
        }),
        cosf: host(function (_this, args)
        {
            return asFloat(Math.cos(num(args[0])));
        }),
        localtime_r: host(function (_this, args)
        {
            const seconds = num(unwrap(args[0]));
            const parts = localParts(seconds * 1000);
            const dest = unwrap(args[1]);
            if (!dest || typeof dest !== "object")
            {
                throw new Error("localtime_r expects a tm");
            }
            dest.tm_sec = parts.sec;
            dest.tm_min = parts.min;
            dest.tm_hour = parts.hour;
            dest.tm_mday = parts.mday;
            dest.tm_mon = parts.mon;
            dest.tm_year = parts.year;
            dest.tm_wday = parts.wday;
            return dest;
        }),
        strftime: host(function (_this, args)
        {
            const dest = unwrap(args[0]);
            const max = num(args[1]);
            const fmt = textOf(args[2]);
            const tm = unwrap(args[3]) || {};
            const pad = function (n)
            {
                const v = Math.trunc(num(n));
                return (v < 10 ? "0" : "") + String(v);
            };
            const text = String(fmt)
                .replace(/%H/g, pad(tm.tm_hour))
                .replace(/%M/g, pad(tm.tm_min))
                .replace(/%S/g, pad(tm.tm_sec));
            return writeCString(dest, text, max);
        }),
        fabsf,
        fabs: host(function (_this, args)
        {
            return asFloat(Math.abs(num(args[0])));
        }),
        sin: host(function (_this, args)
        {
            return asFloat(Math.sin(num(args[0])));
        }),
        cos: host(function (_this, args)
        {
            return asFloat(Math.cos(num(args[0])));
        }),
        sqrt: host(function (_this, args)
        {
            return asFloat(Math.sqrt(num(args[0])));
        }),
        syslog: noop,
        openlog: noop,
        setlogmask: noop,
        printf: noop,
        fprintf: noop,
        signal: noop
    };
    for (const name of Object.keys(table))
    {
        ctx.functions.set(name, table[name]);
    }
    ctx.hostCtors = new Map();
    ctx.hostCtors.set("GPIO", function ()
    {
        return {
            __class: "GPIO",
            Init()
            {
                return true;
            }
        };
    });
    ctx.hostCtors.set("RGBMatrix", function (args)
    {
        return constructMatrix(ctx, args);
    });
    ctx.hostCtors.set("rgb_matrix::Font", function ()
    {
        return makeFont(ctx);
    });
    ctx.hostCtors.set("Font", function ()
    {
        return makeFont(ctx);
    });
    const colorCtor = function (args)
    {
        return {
            __class: "rgb_matrix::Color",
            r: num(args[0]),
            g: num(args[1]),
            b: num(args[2])
        };
    };
    ctx.hostCtors.set("rgb_matrix::Color", colorCtor);
    ctx.hostCtors.set("Color", colorCtor);
    const drawText = host(function (_this, args)
    {
        const canvas = unwrap(args[0]);
        const font = unwrap(args[1]);
        const color = args[4] || { r: 255, g: 255, b: 255 };
        if (!canvas || typeof canvas.SetPixel !== "function" || !font)
        {
            return 0;
        }
        let text = args[5];
        let spacing = 0;
        if (args.length >= 7)
        {
            text = args[6];
            spacing = num(args[7]);
        }
        return drawBdfText(function (px, py, r, g, b)
        {
            canvas.SetPixel(px, py, r, g, b);
        }, font, num(args[2]), num(args[3]), num(color.r), num(color.g), num(color.b), textOf(text), spacing);
    });
    ctx.functions.set("rgb_matrix::DrawText", drawText);
    ctx.functions.set("DrawText", drawText);
}

function writeCString(dest, text, max)
{
    const raw = text == null ? "" : String(text);
    const room = max == null ? raw.length : Math.max(0, Math.trunc(max) - 1);
    const clipped = raw.slice(0, room);
    if (Array.isArray(dest))
    {
        let i = 0;
        for (; i < clipped.length && i < dest.length; i++)
        {
            dest[i] = clipped.charCodeAt(i);
        }
        if (i < dest.length)
        {
            dest[i] = 0;
        }
    }
    return clipped.length;
}

function fillValue(dest, value)
{
    if (Array.isArray(dest))
    {
        for (let i = 0; i < dest.length; i++)
        {
            if (Array.isArray(dest[i]))
            {
                fillValue(dest[i], value);
            }
            else if (dest[i] && dest[i].__struct)
            {
                fillValue(dest[i], value);
            }
            else
            {
                dest[i] = value;
            }
        }
        return;
    }
    if (dest && dest.__struct)
    {
        for (const key of Object.keys(dest))
        {
            if (key === "__struct")
            {
                continue;
            }
            dest[key] = value;
        }
    }
}

function roughSize(value)
{
    const target = value && value.__ptr ? value.lv.get() : value;
    if (Array.isArray(target))
    {
        if (target.length && Array.isArray(target[0]))
        {
            return target.length * target[0].length;
        }
        return target.length;
    }
    return 1;
}

function createCanvas(width, height)
{
    const matrix = new VirtualMatrix(width, height);
    return {
        __class: "FrameCanvas",
        __matrix: matrix,
        SetPixel(x, y, r, g, b)
        {
            matrix.setPixel(num(x), num(y), num(r), num(g), num(b));
        },
        Clear()
        {
            matrix.clear();
        },
        Fill(r, g, b)
        {
            matrix.fill(num(r), num(g), num(b));
        }
    };
}

function lookupSource(ctx, path)
{
    if (!ctx.files || path == null)
    {
        return null;
    }
    const raw = String(path);
    const keys = [raw, raw.replace(/^\.\//, "")];
    for (const key of keys)
    {
        if (ctx.files.has(key))
        {
            return ctx.files.get(key);
        }
    }
    return null;
}

function makeFont(ctx)
{
    return {
        __class: "rgb_matrix::Font",
        baseLine: 0,
        fontHeight: -1,
        glyphs: new Map(),
        LoadFont(path)
        {
            const text = lookupSource(ctx, textOf(path));
            if (text == null)
            {
                return false;
            }
            const parsed = parseBdf(text);
            this.baseLine = parsed.baseline;
            this.fontHeight = parsed.height;
            this.glyphs = parsed.glyphs;
            return true;
        },
        baseline()
        {
            return this.baseLine;
        },
        height()
        {
            return this.fontHeight;
        }
    };
}

function publishMatrixFrame(ctx)
{
    if (!ctx.matrix)
    {
        return;
    }
    const snap = ctx.matrix.active.__matrix.snapshot();
    snap.brightness = ctx.matrix.brightness;
    ctx.pendingFrame = snap;
    ctx.frameReady = true;
}

function matrixShape(args)
{
    const second = args[1];
    const opts = second && second.__ptr ? second.lv.get() : second;
    if (opts && typeof opts === "object")
    {
        return {
            rows: num(opts.rows) || 32,
            cols: num(opts.cols) || 32,
            chain: num(opts.chain_length) || 1,
            brightness: opts.brightness != null ? num(opts.brightness) : 100
        };
    }
    return {
        rows: num(second) || 32,
        cols: 32,
        chain: num(args[2]) || 1,
        brightness: 100
    };
}

function constructMatrix(ctx, args)
{
    const shape = matrixShape(args);
    const width = shape.cols * shape.chain;
    const height = shape.rows;
    const front = createCanvas(width, height);
    const back = createCanvas(width, height);
    const matrix = {
        __class: "RGBMatrix",
        width,
        height,
        brightness: shape.brightness,
        active: front,
        spare: back,
        CreateFrameCanvas()
        {
            return this.spare;
        },
        SwapOnVSync(canvas)
        {
            const shown = canvas || this.spare;
            const returned = this.active;
            this.active = shown;
            this.spare = returned;
            const snap = shown.__matrix.snapshot();
            snap.brightness = this.brightness;
            ctx.pendingFrame = snap;
            ctx.frameReady = true;
            return returned;
        },
        SetPixel(x, y, r, g, b)
        {
            this.active.SetPixel(x, y, r, g, b);
        },
        Clear()
        {
            this.active.Clear();
        },
        Fill(r, g, b)
        {
            this.active.Fill(r, g, b);
        }
    };
    ctx.matrix = matrix;
    return matrix;
}

function* run(program, ctx, global)
{
    for (const decl of program.globalVars)
    {
        if (decl.kind === "enum")
        {
            yield* execEnum(decl, global, ctx);
        }
        else
        {
            yield* execVars(decl, global, ctx);
        }
    }
    const main = ctx.functions.get("main");
    if (!main || !main.body)
    {
        throw new Error("No main() to run");
    }
    const scope = new Scope(global, "func", ctx);
    scope.fn = main;
    if (main.params[0] && main.params[0].name)
    {
        scope.define(main.params[0].name, ctx.argc);
    }
    if (main.params[1] && main.params[1].name)
    {
        scope.define(main.params[1].name, ctx.argv);
    }
    yield* execStatement(main.body, scope, ctx);
}

function guard(ctx)
{
    ctx.stmtCount++;
    if (ctx.stmtCount > ctx.stmtLimit)
    {
        throw new Error("Statement limit exceeded at line " + ctx.line + " (possible infinite loop)");
    }
}

function* execStatement(node, env, ctx)
{
    if (!node || node.kind === "empty" || node.kind === "using")
    {
        return;
    }
    if (node.line)
    {
        ctx.line = node.line;
    }
    guard(ctx);
    switch (node.kind)
    {
        case "block":
            yield* execBlock(node, env, ctx);
            return;
        case "if":
            yield* execIf(node, env, ctx);
            return;
        case "while":
            yield* execWhile(node, env, ctx);
            return;
        case "for":
            yield* execFor(node, env, ctx);
            return;
        case "for-range":
            yield* execForRange(node, env, ctx);
            return;
        case "switch":
            yield* execSwitch(node, env, ctx);
            return;
        case "return":
            ctx.flow = {
                type: "return",
                value: node.expr ? yield* evalExpr(node.expr, env, ctx) : 0
            };
            return;
        case "break":
            ctx.flow = { type: "break" };
            return;
        case "continue":
            ctx.flow = { type: "continue" };
            return;
        case "vars":
            yield* execVars(node, env, ctx);
            break;
        case "class":
            defineLocalClass(node, ctx);
            break;
        case "enum":
            yield* execEnum(node, env, ctx);
            break;
        case "expr":
            yield* evalExpr(node.expr, env, ctx);
            break;
        default:
            throw new Error("Bad statement " + node.kind + " at line " + ctx.line);
    }
    if (ctx.flow)
    {
        return;
    }
    if (ctx.frameReady)
    {
        const frame = ctx.pendingFrame;
        ctx.frameReady = false;
        ctx.stmtCount = 0;
        yield frame;
    }
}

function* execBlock(node, env, ctx)
{
    const scope = new Scope(env, "block", ctx);
    for (const statement of node.statements)
    {
        yield* execStatement(statement, scope, ctx);
        if (ctx.flow)
        {
            return;
        }
    }
}

function* execIf(node, env, ctx)
{
    if (truthy(yield* evalExpr(node.test, env, ctx)))
    {
        yield* execStatement(node.then, env, ctx);
    }
    else if (node.else)
    {
        yield* execStatement(node.else, env, ctx);
    }
}

function* execWhile(node, env, ctx)
{
    while (truthy(yield* evalExpr(node.test, env, ctx)))
    {
        yield* execStatement(node.body, env, ctx);
        if (ctx.flow && ctx.flow.type === "return")
        {
            return;
        }
        if (ctx.flow && ctx.flow.type === "break")
        {
            ctx.flow = null;
            return;
        }
        if (ctx.flow && ctx.flow.type === "continue")
        {
            ctx.flow = null;
        }
    }
}

function* execFor(node, env, ctx)
{
    const scope = new Scope(env, "block", ctx);
    if (node.init)
    {
        if (node.init.kind === "vars")
        {
            yield* execVars(node.init, scope, ctx);
        }
        else if (node.init.kind === "expr")
        {
            yield* evalExpr(node.init.expr, scope, ctx);
        }
        else
        {
            yield* execStatement(node.init, scope, ctx);
        }
    }
    while (true)
    {
        if (node.test && !truthy(yield* evalExpr(node.test, scope, ctx)))
        {
            break;
        }
        yield* execStatement(node.body, scope, ctx);
        if (ctx.flow && ctx.flow.type === "return")
        {
            return;
        }
        if (ctx.flow && ctx.flow.type === "break")
        {
            ctx.flow = null;
            return;
        }
        if (ctx.flow && ctx.flow.type === "continue")
        {
            ctx.flow = null;
        }
        if (node.step)
        {
            yield* evalExpr(node.step, scope, ctx);
        }
    }
}

function* execEnum(node, env, ctx)
{
    for (const item of node.enumerators)
    {
        const value = item.init ? yield* evalExpr(item.init, env, ctx) : 0;
        env.define(item.name, Math.trunc(num(value)));
    }
}

function* execForRange(node, env, ctx)
{
    const value = yield* evalExpr(node.iter, env, ctx);
    const items = value && value.__vector ? value.items : value;
    if (!items || typeof items.length !== "number")
    {
        throw new Error("range-for needs a vector or array at line " + ctx.line);
    }
    for (let i = 0; i < items.length; i++)
    {
        const scope = new Scope(env, "block", ctx);
        const item = items[i];
        if (node.isRef)
        {
            const index = i;
            scope.defineRef(node.name, {
                get()
                {
                    return items[index];
                },
                set(next)
                {
                    items[index] = next;
                }
            });
        }
        else if (item && item.__fields && item.__class)
        {
            scope.define(node.name, copyInstance(item));
        }
        else
        {
            scope.define(node.name, item);
        }
        yield* execStatement(node.body, scope, ctx);
        if (ctx.flow && ctx.flow.type === "return")
        {
            return;
        }
        if (ctx.flow && ctx.flow.type === "break")
        {
            ctx.flow = null;
            return;
        }
        if (ctx.flow && ctx.flow.type === "continue")
        {
            ctx.flow = null;
        }
    }
}

function* execSwitch(node, env, ctx)
{
    const key = yield* evalExpr(node.expr, env, ctx);
    let matched = false;
    for (const clause of node.cases)
    {
        if (!matched)
        {
            if (clause.isDefault)
            {
                matched = true;
            }
            else
            {
                const label = yield* evalExpr(clause.value, env, ctx);
                if (num(label) === num(key))
                {
                    matched = true;
                }
            }
        }
        if (!matched)
        {
            continue;
        }
        for (const statement of clause.statements)
        {
            yield* execStatement(statement, env, ctx);
            if (ctx.flow && ctx.flow.type === "break")
            {
                ctx.flow = null;
                return;
            }
            if (ctx.flow && (ctx.flow.type === "return" || ctx.flow.type === "continue"))
            {
                return;
            }
        }
    }
}

function defineLocalClass(node, ctx)
{
    let cls = ctx.classes.get(node.name);
    if (!cls)
    {
        cls = {
            name: node.name,
            fields: [],
            methods: new Map(),
            ctor: null,
            statics: new Map(),
            isPod: true
        };
        ctx.classes.set(node.name, cls);
    }
    for (const member of node.members)
    {
        if (member.kind !== "vars")
        {
            cls.isPod = false;
            continue;
        }
        for (const decl of member.decls)
        {
            if (!cls.fields.some(function (field) { return field.name === decl.name; }))
            {
                cls.fields.push({
                    name: decl.name,
                    typeName: member.typeName,
                    pointer: decl.pointer || 0,
                    init: decl.init || null,
                    arrayDims: decl.arrayDims && decl.arrayDims.length ? decl.arrayDims : null
                });
            }
        }
    }
}

function* execVars(node, env, ctx)
{
    for (const decl of node.decls)
    {
        if (decl.className)
        {
            const value = yield* makeInit(node, decl, env, ctx);
            const cls = ctx.classes.get(decl.className);
            if (!cls)
            {
                throw new Error("No class " + decl.className);
            }
            cls.statics.set(decl.name, value);
            continue;
        }
        const fnScope = findFn(env);
        if (node.isStatic && fnScope)
        {
            if (!fnScope.fn.statics)
            {
                fnScope.fn.statics = new Map();
            }
            if (!fnScope.fn.statics.has(decl.name))
            {
                fnScope.fn.statics.set(decl.name, yield* makeInit(node, decl, env, ctx));
            }
            env.define(decl.name, fnScope.fn.statics.get(decl.name));
            continue;
        }
        const value = yield* makeInit(node, decl, env, ctx);
        env.define(decl.name, value);
    }
}

function* makeInit(node, decl, env, ctx)
{
    if (decl.arrayDims && decl.arrayDims.length)
    {
        return yield* allocArray(node.typeName, decl.arrayDims, decl.init, env, ctx, node.typeArgs);
    }
    if (isStringType(node.typeName))
    {
        if (decl.ctorArgs)
        {
            return yield* construct(node.typeName, decl.ctorArgs, env, ctx);
        }
        if (decl.init)
        {
            return makeString(textOf(yield* evalExpr(decl.init, env, ctx)));
        }
        return makeString("");
    }
    if (decl.ctorArgs)
    {
        return yield* construct(node.typeName, decl.ctorArgs, env, ctx);
    }
    if (decl.init)
    {
        const value = yield* evalExpr(decl.init, env, ctx);
        if (decl.pointer)
        {
            return value;
        }
        return fitDeclared(node.typeName, coerceAssign(null, value));
    }
    if (node.typeName === "vector" || node.typeName === "deque")
    {
        return emptyVector(node.typeArgs);
    }
    if (ctx.hostCtors && ctx.hostCtors.has(node.typeName))
    {
        return ctx.hostCtors.get(node.typeName)([], ctx);
    }
    if (isUserClass(ctx, node.typeName))
    {
        return yield* construct(node.typeName, [], env, ctx);
    }
    if (isStructType(ctx, node.typeName))
    {
        return makeStruct(ctx, node.typeName);
    }
    if (node.typeName === "bool")
    {
        return false;
    }
    if (node.typeName === "float" || node.typeName === "double")
    {
        return asFloat(0);
    }
    if (decl.pointer)
    {
        return null;
    }
    return 0;
}

function isUserClass(ctx, name)
{
    const cls = ctx.classes.get(name);
    return !!(cls && !cls.isPod);
}

function isStructType(ctx, name)
{
    if (HOST_STRUCTS.has(name))
    {
        return true;
    }
    const cls = ctx.classes.get(name);
    return !!(cls && cls.isPod);
}

function fieldNames(ctx, typeName)
{
    if (HOST_STRUCTS.has(typeName))
    {
        return HOST_STRUCTS.get(typeName).map(function (field) { return field.name; });
    }
    const cls = ctx.classes.get(typeName);
    if (!cls)
    {
        throw new Error("No fields for " + typeName + " at line " + ctx.line);
    }
    return cls.fields.map(function (field) { return field.name; });
}

function makeStruct(ctx, typeName)
{
    const obj = { __struct: typeName };
    if (HOST_STRUCTS.has(typeName))
    {
        for (const field of HOST_STRUCTS.get(typeName))
        {
            obj[field.name] = defaultField(field.typeName);
        }
        if (typeName === "RGBMatrix::Options")
        {
            obj.rows = 32;
            obj.cols = 32;
            obj.chain_length = 1;
            obj.parallel = 1;
            obj.brightness = 100;
        }
        return obj;
    }
    const cls = ctx.classes.get(typeName);
    if (!cls)
    {
        throw new Error("Unknown struct " + typeName + " at line " + ctx.line);
    }
    for (const field of cls.fields)
    {
        obj[field.name] = defaultField(field.typeName);
    }
    return obj;
}

function makeInstance(ctx, typeName)
{
    const cls = ctx.classes.get(typeName);
    if (!cls)
    {
        throw new Error("Unknown class " + typeName);
    }
    const obj = { __class: typeName, __fields: {} };
    for (const field of cls.fields)
    {
        obj.__fields[field.name] = defaultField(field.typeName);
    }
    return obj;
}

function* construct(typeName, argNodes, env, ctx)
{
    if (isStringType(typeName))
    {
        const args = [];
        for (const arg of argNodes)
        {
            args.push(yield* evalExpr(arg, env, ctx));
        }
        const raw = args[0];
        return makeString(raw == null ? "" : textOf(raw));
    }
    if (typeName === "vector" || typeName === "deque")
    {
        return { __vector: true, elemType: null, items: [] };
    }
    if (ctx.hostCtors && ctx.hostCtors.has(typeName))
    {
        const args = [];
        for (const arg of argNodes)
        {
            args.push(yield* evalExpr(arg, env, ctx));
        }
        return ctx.hostCtors.get(typeName)(args, ctx);
    }
    const obj = makeInstance(ctx, typeName);
    const cls = ctx.classes.get(typeName);
    if (cls)
    {
        yield* allocMemberArrays(obj, cls, env, ctx);
        yield* applyFieldInits(obj, cls, ctx);
    }
    if (cls && cls.ctor && cls.ctor.body)
    {
        yield* callUser(cls.ctor, obj, argNodes, env, ctx);
    }
    return obj;
}

function* allocMemberArrays(obj, cls, env, ctx)
{
    for (const field of cls.fields)
    {
        if (!field.arrayDims || !field.arrayDims.length)
        {
            continue;
        }
        obj.__fields[field.name] = yield* allocArray(field.typeName, field.arrayDims, null, env, ctx, null);
    }
}

function* applyFieldInits(obj, cls, ctx)
{
    const scope = new Scope(ctx.global, "func", ctx);
    scope.thisObj = obj;
    for (const field of cls.fields)
    {
        if (!field.init)
        {
            continue;
        }
        const value = yield* evalExpr(field.init, scope, ctx);
        obj.__fields[field.name] = coerceField(field, value);
    }
}

function coerceField(field, value)
{
    if (field.pointer)
    {
        return value;
    }
    const typeName = field.typeName;
    if (typeName === "float" || typeName === "double")
    {
        return asFloat(num(value));
    }
    if (typeName === "bool")
    {
        return truthy(value);
    }
    if (isStringType(typeName))
    {
        return makeString(textOf(value));
    }
    if (typeName === "int" || typeName === "char" || typeName === "short" || typeName === "long" || typeName === "unsigned" || typeName === "unsigned int" || typeName === "size_t" || typeName === "time_t" || typeName === "uint8_t")
    {
        return Math.trunc(num(value));
    }
    return value;
}

function* callUser(fn, thisObj, argNodes, callerEnv, ctx)
{
    const scope = new Scope(fn.closure || ctx.global, "func", ctx);
    scope.fn = fn;
    scope.thisObj = thisObj;
    for (let i = 0; i < fn.params.length; i++)
    {
        const param = fn.params[i];
        if (!param || !param.name)
        {
            if (argNodes[i])
            {
                yield* evalExpr(argNodes[i], callerEnv, ctx);
            }
            continue;
        }
        const missing = !argNodes[i];
        if (param.isRef)
        {
            const lv = yield* evalLValue(argNodes[i], callerEnv, ctx);
            scope.defineRef(param.name, lv);
        }
        else if (missing && param.default)
        {
            const value = yield* evalExpr(param.default, callerEnv, ctx);
            scope.define(param.name, coerceParam(param, value));
        }
        else
        {
            const value = yield* evalExpr(argNodes[i], callerEnv, ctx);
            scope.define(param.name, coerceParam(param, value));
        }
    }
    if (fn.inits && thisObj && thisObj.__fields)
    {
        for (const init of fn.inits)
        {
            let value = 0;
            if (init.args && init.args.length)
            {
                value = yield* evalExpr(init.args[0], scope, ctx);
            }
            thisObj.__fields[init.name] = value;
        }
    }
    const savedFlow = ctx.flow;
    ctx.flow = null;
    yield* execStatement(fn.body, scope, ctx);
    let returned = 0;
    if (ctx.flow && ctx.flow.type === "return")
    {
        returned = ctx.flow.value;
        ctx.flow = savedFlow && savedFlow.type !== "return" ? savedFlow : null;
    }
    else if (ctx.flow && ctx.flow.type !== "return")
    {
        const flow = ctx.flow;
        ctx.flow = null;
        throw new Error("'" + flow.type + "' escaped function " + fn.name + " at line " + ctx.line);
    }
    else
    {
        ctx.flow = savedFlow || null;
    }
    return returned;
}

function coerceAssign(current, value)
{
    if (value && value.__brace)
    {
        return value;
    }
    if (value && value.__struct)
    {
        return Object.assign({ __struct: value.__struct }, value);
    }
    if (value && value.__class === "string")
    {
        return makeString(value.s);
    }
    return value;
}

function braceToStruct(ctx, typeName, brace)
{
    const obj = makeStruct(ctx, typeName);
    const names = fieldNames(ctx, typeName);
    for (let i = 0; i < names.length; i++)
    {
        let value = brace.items[i];
        if (value && value.__float)
        {
            value = value.v;
        }
        obj[names[i]] = value;
    }
    return obj;
}

function emptyVector(typeArgs)
{
    return {
        __vector: true,
        elemType: typeArgs ? typeArgs[0] : null,
        items: []
    };
}

function* evalInitScalar(node, env, ctx)
{
    if (node && node.kind === "literal" && !node.string)
    {
        return node.value;
    }
    return scalar(yield* evalExpr(node, env, ctx));
}

function* allocArray(typeName, dims, init, env, ctx, typeArgs)
{
    const sizes = [];
    for (const dim of dims)
    {
        if (dim == null)
        {
            sizes.push(0);
        }
        else
        {
            sizes.push(Math.trunc(num(yield* evalExpr(dim, env, ctx))));
        }
    }
    if (sizes.length === 1)
    {
        const arr = new Array(sizes[0]);
        const structElem = isStructType(ctx, typeName);
        for (let i = 0; i < sizes[0]; i++)
        {
            if (typeName === "vector")
            {
                arr[i] = emptyVector(typeArgs);
            }
            else
            {
                arr[i] = structElem ? makeStruct(ctx, typeName) : 0;
            }
        }
        if (init && init.kind === "brace")
        {
            for (let i = 0; i < sizes[0] && i < init.items.length; i++)
            {
                if (structElem)
                {
                    arr[i] = yield* structFromInit(typeName, init.items[i], env, ctx);
                }
                else
                {
                    arr[i] = yield* evalExpr(init.items[i], env, ctx);
                }
            }
        }
        return arr;
    }
    if (sizes.length === 2)
    {
        let rows = sizes[0];
        const cols = sizes[1];
        if (rows === 0 && init && init.kind === "brace")
        {
            rows = init.items.length;
        }
        const arr = [];
        for (let r = 0; r < rows; r++)
        {
            const row = new Array(cols);
            for (let c = 0; c < cols; c++)
            {
                row[c] = 0;
            }
            arr.push(row);
        }
        if (init && init.kind === "brace")
        {
            const nested = init.items.length > 0 && init.items[0].kind === "brace";
            if (nested)
            {
                for (let r = 0; r < rows && r < init.items.length; r++)
                {
                    const rowInit = init.items[r];
                    for (let c = 0; c < cols && c < rowInit.items.length; c++)
                    {
                        arr[r][c] = yield* evalInitScalar(rowInit.items[c], env, ctx);
                    }
                }
            }
            else
            {
                let k = 0;
                for (let r = 0; r < rows; r++)
                {
                    for (let c = 0; c < cols; c++)
                    {
                        if (k < init.items.length)
                        {
                            arr[r][c] = yield* evalInitScalar(init.items[k], env, ctx);
                        }
                        k++;
                    }
                }
            }
        }
        return arr;
    }
    throw new Error("Only 1D and 2D arrays are supported (line " + ctx.line + ")");
}

function* structFromInit(typeName, node, env, ctx)
{
    if (!node || node.kind !== "brace")
    {
        const value = yield* evalExpr(node, env, ctx);
        if (value && value.__struct)
        {
            return Object.assign({ __struct: value.__struct }, value);
        }
        return value;
    }
    const obj = makeStruct(ctx, typeName);
    const names = fieldNames(ctx, typeName);
    for (let i = 0; i < names.length && i < node.items.length; i++)
    {
        obj[names[i]] = scalar(yield* evalExpr(node.items[i], env, ctx));
    }
    return obj;
}

function scalar(value)
{
    if (value && value.__float)
    {
        return value.v;
    }
    return value;
}

function* evalExpr(node, env, ctx)
{
    if (!node)
    {
        return 0;
    }
    if (node.line)
    {
        ctx.line = node.line;
    }
    switch (node.kind)
    {
        case "literal":
            if (node.string)
            {
                return node.value;
            }
            if (node.float)
            {
                return asFloat(node.value);
            }
            return node.value;
        case "ident":
            return env.get(node.name);
        case "this":
        {
            const fnScope = findFn(env);
            if (!fnScope || !fnScope.thisObj)
            {
                throw new Error("'this' outside a method at line " + ctx.line);
            }
            return fnScope.thisObj;
        }
        case "paren":
            return yield* evalExpr(node.expr, env, ctx);
        case "lambda":
            return {
                __userFn: {
                    name: "<lambda>",
                    params: node.params,
                    body: node.body,
                    closure: env,
                    inits: null
                }
            };
        case "brace":
        {
            const items = [];
            for (const item of node.items)
            {
                items.push(yield* evalExpr(item, env, ctx));
            }
            return { __brace: true, items };
        }
        case "unary":
            return yield* evalUnary(node, env, ctx);
        case "postfix":
            return yield* evalPostfix(node, env, ctx);
        case "assign":
        {
            const lv = yield* evalLValue(node.left, env, ctx);
            let value = yield* evalExpr(node.right, env, ctx);
            if (node.op !== "=")
            {
                value = applyBin(node.op.slice(0, -1), lv.get(), value);
            }
            value = assignInto(ctx, lv.get(), value);
            lv.set(value);
            return value;
        }
        case "binary":
        {
            if (node.op === "&&")
            {
                const left = yield* evalExpr(node.left, env, ctx);
                if (!truthy(left))
                {
                    return left;
                }
                return yield* evalExpr(node.right, env, ctx);
            }
            if (node.op === "||")
            {
                const left = yield* evalExpr(node.left, env, ctx);
                if (truthy(left))
                {
                    return left;
                }
                return yield* evalExpr(node.right, env, ctx);
            }
            if (node.op === ",")
            {
                yield* evalExpr(node.left, env, ctx);
                return yield* evalExpr(node.right, env, ctx);
            }
            const left = yield* evalExpr(node.left, env, ctx);
            const right = yield* evalExpr(node.right, env, ctx);
            return applyBin(node.op, left, right);
        }
        case "ternary":
            if (truthy(yield* evalExpr(node.test, env, ctx)))
            {
                return yield* evalExpr(node.yes, env, ctx);
            }
            return yield* evalExpr(node.no, env, ctx);
        case "cast":
            return castValue(node.typeName, yield* evalExpr(node.expr, env, ctx));
        case "sizeof":
            if (node.expr)
            {
                return roughSize(yield* evalExpr(node.expr, env, ctx));
            }
            return 1;
        case "new":
            return yield* construct(node.typeName, node.args, env, ctx);
        case "delete":
            yield* evalExpr(node.expr, env, ctx);
            return 0;
        case "call":
            return yield* evalCall(node, env, ctx);
        case "member":
        {
            const obj = unwrap(yield* evalExpr(node.object, env, ctx));
            return readMember(obj, node.name, ctx);
        }
        case "index":
        {
            const arr = yield* evalExpr(node.object, env, ctx);
            const index = Math.trunc(num(yield* evalExpr(node.index, env, ctx)));
            return readIndex(arr, index, ctx);
        }
        default:
            throw new Error("Bad expression " + node.kind + " at line " + ctx.line);
    }
}

function assignInto(ctx, current, value)
{
    if (current && current.__class === "string")
    {
        return makeString(textOf(value));
    }
    if (value && value.__brace)
    {
        const typeName = current && current.__struct;
        if (!typeName)
        {
            throw new Error("Brace initializer has no struct type at line " + ctx.line);
        }
        return braceToStruct(ctx, typeName, value);
    }
    if (value && value.__fields && value.__class)
    {
        return copyInstance(value);
    }
    if (value && value.__struct)
    {
        return Object.assign({ __struct: value.__struct }, value);
    }
    return value;
}

function unwrap(value)
{
    if (value && value.__ptr)
    {
        return value.lv.get();
    }
    return value;
}

function readIndex(arr, index, ctx)
{
    if (arr && arr.__zeroRow)
    {
        return 0;
    }
    if (typeof arr === "string" || (arr && arr.__class === "string"))
    {
        const text = typeof arr === "string" ? arr : (arr.s || "");
        if (index < 0 || index >= text.length)
        {
            return 0;
        }
        return text.charCodeAt(index);
    }
    const target = arr && arr.__vector ? arr.items : arr;
    if (!target || typeof target.length !== "number")
    {
        throw new Error("Indexing a non-array at line " + ctx.line);
    }
    if (index < 0 || index >= target.length)
    {
        if (arr && arr.__vector)
        {
            throw new Error("Index " + index + " out of range " + target.length + " at line " + ctx.line);
        }
        if (target.length > 0 && Array.isArray(target[0]))
        {
            return ZERO_ROW;
        }
        return 0;
    }
    return target[index];
}

function readMember(obj, name, ctx)
{
    if (obj == null)
    {
        throw new Error("Member '" + name + "' on null at line " + ctx.line);
    }
    if (obj.__fields && Object.prototype.hasOwnProperty.call(obj.__fields, name))
    {
        return obj.__fields[name];
    }
    if (obj.__vector)
    {
        return bindVector(obj, name, ctx);
    }
    if (obj.__class && ctx.classes.has(obj.__class))
    {
        const method = lookupMethod(ctx, obj.__class, name);
        if (method)
        {
            return { __userFn: method, __this: obj };
        }
    }
    if (typeof obj[name] === "function")
    {
        return {
            __host: true,
            __this: obj,
            __call: function (_this, args)
            {
                return obj[name].apply(obj, args.map(scalar));
            }
        };
    }
    if (Object.prototype.hasOwnProperty.call(obj, name))
    {
        return obj[name];
    }
    throw new Error("No member '" + name + "' at line " + ctx.line);
}

function bindVector(vec, name, ctx)
{
    return {
        __host: true,
        __this: vec,
        __call: function (_this, args)
        {
            if (name === "push_back" || name === "push_front")
            {
                const value = storedSequenceValue(args[0], vec, ctx);
                if (name === "push_front")
                {
                    vec.items.unshift(value);
                }
                else
                {
                    vec.items.push(value);
                }
                return 0;
            }
            if (name === "front")
            {
                if (!vec.items.length)
                {
                    throw new Error("front of empty sequence at line " + ctx.line);
                }
                return vec.items[0];
            }
            if (name === "clear")
            {
                vec.items.length = 0;
                return 0;
            }
            if (name === "empty")
            {
                return vec.items.length === 0;
            }
            if (name === "size")
            {
                return vec.items.length;
            }
            if (name === "back")
            {
                return vec.items[vec.items.length - 1];
            }
            if (name === "pop_back")
            {
                vec.items.pop();
                return 0;
            }
            if (name === "begin")
            {
                return { __iter: true, vec, index: 0 };
            }
            if (name === "erase")
            {
                const it = args[0];
                const index = it && it.__iter ? it.index : Math.trunc(num(it));
                if (index >= 0 && index < vec.items.length)
                {
                    vec.items.splice(index, 1);
                }
                return { __iter: true, vec, index };
            }
            throw new Error("vector has no method " + name);
        }
    };
}

function* evalUnary(node, env, ctx)
{
    if (node.op === "++" || node.op === "--")
    {
        const lv = yield* evalLValue(node.expr, env, ctx);
        const next = num(lv.get()) + (node.op === "++" ? 1 : -1);
        lv.set(next);
        return next;
    }
    if (node.op === "&")
    {
        const lv = yield* evalLValue(node.expr, env, ctx);
        return { __ptr: true, lv };
    }
    const value = yield* evalExpr(node.expr, env, ctx);
    if (node.op === "!")
    {
        return !truthy(value);
    }
    if (node.op === "-")
    {
        return isFloat(value) ? asFloat(-num(value)) : -num(value);
    }
    if (node.op === "+")
    {
        return isFloat(value) ? asFloat(num(value)) : num(value);
    }
    if (node.op === "~")
    {
        return ~num(value);
    }
    if (node.op === "*")
    {
        return unwrap(value);
    }
    throw new Error("Bad unary " + node.op);
}

function* evalPostfix(node, env, ctx)
{
    const lv = yield* evalLValue(node.expr, env, ctx);
    const current = num(lv.get());
    const next = current + (node.op === "++" ? 1 : -1);
    lv.set(next);
    return current;
}

function* evalLValue(node, env, ctx)
{
    if (node.kind === "ident")
    {
        return env.lookupSlot(node.name);
    }
    if (node.kind === "member")
    {
        const obj = unwrap(yield* evalExpr(node.object, env, ctx));
        if (obj && obj.__fields && Object.prototype.hasOwnProperty.call(obj.__fields, node.name))
        {
            return {
                get()
                {
                    return obj.__fields[node.name];
                },
                set(value)
                {
                    obj.__fields[node.name] = value;
                }
            };
        }
        return {
            get()
            {
                return obj[node.name];
            },
            set(value)
            {
                obj[node.name] = value;
            }
        };
    }
    if (node.kind === "index")
    {
        const arr = yield* evalExpr(node.object, env, ctx);
        const index = Math.trunc(num(yield* evalExpr(node.index, env, ctx)));
        const target = arr && arr.__vector ? arr.items : arr;
        if (!target || typeof target.length !== "number")
        {
            throw new Error("Bad index lvalue " + index + " at line " + ctx.line);
        }
        if (arr && arr.__vector && (index < 0 || index >= target.length))
        {
            throw new Error("Bad index lvalue " + index + " at line " + ctx.line);
        }
        return {
            get()
            {
                if (index < 0 || index >= target.length)
                {
                    return 0;
                }
                return target[index];
            },
            set(value)
            {
                if (index < 0 || index >= target.length)
                {
                    return;
                }
                target[index] = value;
            }
        };
    }
    if (node.kind === "paren")
    {
        return yield* evalLValue(node.expr, env, ctx);
    }
    throw new Error("Not an lvalue (" + node.kind + ") at line " + ctx.line);
}

function storedSequenceValue(value, vec, ctx)
{
    if (value && value.__brace)
    {
        return braceToStruct(ctx, vec.elemType, value);
    }
    if (value && value.__fields && value.__class)
    {
        return copyInstance(value);
    }
    if (value && value.__struct)
    {
        return Object.assign({ __struct: value.__struct }, value);
    }
    return value;
}

function* evalCall(node, env, ctx)
{
    if (node.callee.kind === "ident" && (node.callee.name === "string" || node.callee.name === "std::string"))
    {
        const value = node.args[0] ? yield* evalExpr(node.args[0], env, ctx) : "";
        return makeString(textOf(value));
    }
    if (node.callee.kind === "ident" && (ctx.classes.has(node.callee.name) || (ctx.hostCtors && ctx.hostCtors.has(node.callee.name))))
    {
        return yield* construct(node.callee.name, node.args, env, ctx);
    }
    if (node.callee.kind === "ident" && (node.callee.name === "make_shared" || node.callee.name === "std::make_shared"))
    {
        const typeName = node.typeArgs && node.typeArgs[0];
        if (!typeName)
        {
            throw new Error("make_shared needs a type at line " + ctx.line);
        }
        return yield* construct(typeName, node.args, env, ctx);
    }
    if (node.callee.kind === "ident" && (node.callee.name === "std::swap" || node.callee.name === "swap"))
    {
        const left = yield* evalLValue(node.args[0], env, ctx);
        const right = yield* evalLValue(node.args[1], env, ctx);
        const tmp = left.get();
        left.set(right.get());
        right.set(tmp);
        return 0;
    }
    let callee;
    if (node.callee.kind === "member")
    {
        const obj = unwrap(yield* evalExpr(node.callee.object, env, ctx));
        callee = readMember(obj, node.callee.name, ctx);
    }
    else
    {
        callee = yield* evalExpr(node.callee, env, ctx);
    }
    if (!callee)
    {
        throw new Error("Call of null at line " + ctx.line);
    }
    if (callee.__host)
    {
        const args = [];
        for (const arg of node.args)
        {
            args.push(yield* evalExpr(arg, env, ctx));
        }
        return callee.__call(callee.__this, args, ctx);
    }
    if (callee.__userFn)
    {
        return yield* callUser(callee.__userFn, callee.__this, node.args, env, ctx);
    }
    throw new Error("Not a function at line " + ctx.line);
}
