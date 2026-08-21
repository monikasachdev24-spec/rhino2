"use strict";

require("dotenv").config();

const path = require("path");
const crypto = require("crypto");
const express = require("express");
const mysql = require("mysql2/promise");

const app = express();

const PORT = Number(process.env.PORT || 3000);

const IS_PRODUCTION =
    process.env.NODE_ENV === "production";

const SESSION_COOKIE_NAME =
    "rhino_admin_session";

const SESSION_MAX_AGE_SECONDS =
    60 * 60 * 8;


/* =========================================================
   MIDDLEWARE
   ========================================================= */

app.disable("x-powered-by");

app.use(
    express.json({
        limit: "32kb"
    })
);

app.use(
    express.urlencoded({
        extended: false,
        limit: "32kb"
    })
);


/* =========================================================
   ENVIRONMENT VARIABLES
   ========================================================= */

const REQUIRED_ENV = [
    "DB_HOST",
    "DB_USER",
    "DB_PASSWORD",
    "DB_NAME",
    "ADMIN_PASSWORD",
    "ADMIN_SESSION_SECRET"
];


function assertEnvironmentReady() {

    const missing =
        REQUIRED_ENV.filter(
            (key) =>
                !String(
                    process.env[key] || ""
                ).trim()
        );

    if (missing.length > 0) {

        const error =
            new Error(
                `Missing environment variables: ${missing.join(", ")}`
            );

        error.statusCode = 500;

        throw error;
    }
}


/* =========================================================
   MYSQL SETTINGS
   ========================================================= */

function getSslOptions() {

    const useSsl =
        String(
            process.env.DB_SSL || "false"
        ).toLowerCase() === "true";

    if (!useSsl) {
        return undefined;
    }

    return {
        rejectUnauthorized:
            String(
                process.env.DB_SSL_REJECT_UNAUTHORIZED ||
                "true"
            ).toLowerCase() !== "false"
    };
}


function getBaseDatabaseConfig() {

    return {

        host:
            process.env.DB_HOST,

        port:
            Number(
                process.env.DB_PORT ||
                3306
            ),

        user:
            process.env.DB_USER,

        password:
            process.env.DB_PASSWORD,

        ssl:
            getSslOptions()
    };
}


/* =========================================================
   CREATE DATABASE + TABLE AUTOMATICALLY
   ========================================================= */

let pool = null;

let databaseReadyPromise =
    null;


async function ensureDatabaseAndTable() {

    assertEnvironmentReady();

    if (!databaseReadyPromise) {

        databaseReadyPromise =
            (async () => {

                const databaseName =
                    String(
                        process.env.DB_NAME || ""
                    ).trim();


                if (
                    !/^[A-Za-z0-9_]+$/.test(
                        databaseName
                    )
                ) {

                    const error =
                        new Error(
                            "DB_NAME may contain only letters, numbers and underscores."
                        );

                    error.statusCode = 500;

                    throw error;
                }


                /*
                    STEP 1:
                    Connect to MySQL WITHOUT selecting database
                */

                const bootstrapConnection =
                    await mysql.createConnection(
                        getBaseDatabaseConfig()
                    );


                try {

                    /*
                        STEP 2:
                        Create database automatically
                    */

                    await bootstrapConnection.query(
                        `
                            CREATE DATABASE IF NOT EXISTS
                            \`${databaseName}\`

                            CHARACTER SET utf8mb4

                            COLLATE utf8mb4_unicode_ci
                        `
                    );

                } finally {

                    await bootstrapConnection.end();
                }


                /*
                    STEP 3:
                    Now connect to rhinostrength database
                */

                if (!pool) {

                    pool =
                        mysql.createPool({

                            ...getBaseDatabaseConfig(),

                            database:
                                databaseName,

                            waitForConnections:
                                true,

                            connectionLimit:
                                Number(
                                    process.env.DB_CONNECTION_LIMIT ||
                                    4
                                ),

                            queueLimit:
                                0,

                            charset:
                                "utf8mb4"
                        });
                }


                /*
                    STEP 4:
                    Create inquiries table automatically
                */

                await pool.query(`
                    CREATE TABLE IF NOT EXISTS inquiries (

                        id BIGINT UNSIGNED
                            NOT NULL
                            AUTO_INCREMENT,

                        name VARCHAR(80)
                            NOT NULL,

                        phone VARCHAR(30)
                            NOT NULL,

                        message TEXT
                            NOT NULL,

                        status ENUM(
                            'new',
                            'contacted',
                            'closed'
                        )
                            NOT NULL
                            DEFAULT 'new',

                        created_at TIMESTAMP
                            NOT NULL
                            DEFAULT CURRENT_TIMESTAMP,

                        updated_at TIMESTAMP
                            NOT NULL
                            DEFAULT CURRENT_TIMESTAMP
                            ON UPDATE CURRENT_TIMESTAMP,

                        PRIMARY KEY (id)

                    )

                    ENGINE=InnoDB

                    DEFAULT CHARSET=utf8mb4

                    COLLATE=utf8mb4_unicode_ci
                `);

            })()
            .catch(
                (error) => {

                    databaseReadyPromise =
                        null;

                    throw error;
                }
            );
    }

    await databaseReadyPromise;
}


async function getPool() {

    await ensureDatabaseAndTable();

    return pool;
}


/* =========================================================
   HELPERS
   ========================================================= */

function cleanText(value) {

    return String(
        value || ""
    )
        .replace(
            /\0/g,
            ""
        )
        .trim();
}


function safeStringEqual(
    firstValue,
    secondValue
) {

    const firstBuffer =
        Buffer.from(
            String(firstValue),
            "utf8"
        );

    const secondBuffer =
        Buffer.from(
            String(secondValue),
            "utf8"
        );

    if (
        firstBuffer.length !==
        secondBuffer.length
    ) {
        return false;
    }

    return crypto.timingSafeEqual(
        firstBuffer,
        secondBuffer
    );
}


/* =========================================================
   COOKIE HELPERS
   ========================================================= */

function parseCookies(request) {

    const cookies = {};

    const cookieHeader =
        String(
            request.headers.cookie ||
            ""
        );

    cookieHeader
        .split(";")
        .forEach(
            (part) => {

                const separatorIndex =
                    part.indexOf("=");

                if (
                    separatorIndex === -1
                ) {
                    return;
                }

                const name =
                    part
                        .slice(
                            0,
                            separatorIndex
                        )
                        .trim();

                const value =
                    part
                        .slice(
                            separatorIndex + 1
                        )
                        .trim();

                if (!name) {
                    return;
                }

                try {

                    cookies[name] =
                        decodeURIComponent(
                            value
                        );

                } catch (error) {

                    cookies[name] =
                        value;
                }
            }
        );

    return cookies;
}


/* =========================================================
   ADMIN SESSION
   ========================================================= */

function createSessionToken() {

    assertEnvironmentReady();

    const expiresAt =
        Date.now() +
        SESSION_MAX_AGE_SECONDS *
        1000;

    const randomValue =
        crypto
            .randomBytes(18)
            .toString("hex");

    const payload =
        `${expiresAt}.${randomValue}`;

    const signature =
        crypto
            .createHmac(
                "sha256",
                process.env.ADMIN_SESSION_SECRET
            )
            .update(payload)
            .digest("hex");

    return `${payload}.${signature}`;
}


function isValidSessionToken(token) {

    if (!token) {
        return false;
    }

    const parts =
        String(token)
            .split(".");

    if (
        parts.length !== 3
    ) {
        return false;
    }

    const [
        expiresAtText,
        randomValue,
        signature
    ] = parts;

    const expiresAt =
        Number(expiresAtText);

    if (
        !Number.isFinite(expiresAt) ||
        expiresAt <= Date.now() ||
        !randomValue ||
        !signature
    ) {
        return false;
    }

    const payload =
        `${expiresAtText}.${randomValue}`;

    const expectedSignature =
        crypto
            .createHmac(
                "sha256",
                String(
                    process.env.ADMIN_SESSION_SECRET ||
                    ""
                )
            )
            .update(payload)
            .digest("hex");

    return safeStringEqual(
        signature,
        expectedSignature
    );
}


function setAdminSessionCookie(
    response,
    token
) {

    const parts = [

        `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,

        "Path=/",

        "HttpOnly",

        "SameSite=Strict",

        `Max-Age=${SESSION_MAX_AGE_SECONDS}`
    ];

    if (IS_PRODUCTION) {
        parts.push("Secure");
    }

    response.setHeader(
        "Set-Cookie",
        parts.join("; ")
    );
}


function clearAdminSessionCookie(response) {

    const parts = [

        `${SESSION_COOKIE_NAME}=`,

        "Path=/",

        "HttpOnly",

        "SameSite=Strict",

        "Max-Age=0"
    ];

    if (IS_PRODUCTION) {
        parts.push("Secure");
    }

    response.setHeader(
        "Set-Cookie",
        parts.join("; ")
    );
}


function requestIsAuthenticated(request) {

    const cookies =
        parseCookies(request);

    return isValidSessionToken(
        cookies[
            SESSION_COOKIE_NAME
        ]
    );
}


function requireAdmin(
    request,
    response,
    next
) {

    if (
        !requestIsAuthenticated(
            request
        )
    ) {

        return response
            .status(401)
            .json({

                message:
                    "Please sign in to continue."
            });
    }

    return next();
}


/* =========================================================
   INQUIRY ID
   ========================================================= */

function parseInquiryId(value) {

    const id =
        Number(value);

    if (
        !Number.isSafeInteger(id) ||
        id <= 0
    ) {
        return null;
    }

    return id;
}


/* =========================================================
   SEND INQUIRY
   ========================================================= */

app.post(
    "/api/inquiries",
    async (
        request,
        response,
        next
    ) => {

        try {

            const db =
                await getPool();

            const name =
                cleanText(
                    request.body.name
                );

            const phone =
                cleanText(
                    request.body.phone
                );

            const message =
                cleanText(
                    request.body.message
                );

            const website =
                cleanText(
                    request.body.website
                );


            /*
                Honeypot spam field
            */

            if (website) {

                return response
                    .status(200)
                    .json({

                        message:
                            "Thank you. Your inquiry has been sent successfully."
                    });
            }


            if (
                name.length < 2 ||
                name.length > 80
            ) {

                return response
                    .status(400)
                    .json({

                        message:
                            "Please enter a valid name."
                    });
            }


            if (
                phone.length < 6 ||
                phone.length > 30
            ) {

                return response
                    .status(400)
                    .json({

                        message:
                            "Please enter a valid phone number."
                    });
            }


            if (
                message.length < 5 ||
                message.length > 2000
            ) {

                return response
                    .status(400)
                    .json({

                        message:
                            "Please enter a valid message."
                    });
            }


            const [result] =
                await db.execute(
                    `
                        INSERT INTO inquiries (
                            name,
                            phone,
                            message,
                            status
                        )

                        VALUES (
                            ?,
                            ?,
                            ?,
                            'new'
                        )
                    `,
                    [
                        name,
                        phone,
                        message
                    ]
                );


            return response
                .status(201)
                .json({

                    message:
                        "Thank you. Your inquiry has been sent successfully.",

                    inquiryId:
                        Number(
                            result.insertId
                        )
                });

        } catch (error) {

            return next(error);
        }
    }
);


/* =========================================================
   ADMIN LOGIN
   ========================================================= */

app.post(
    "/api/admin/login",
    (
        request,
        response,
        next
    ) => {

        try {

            assertEnvironmentReady();

            const password =
                String(
                    request.body.password ||
                    ""
                );

            const correctPassword =
                String(
                    process.env.ADMIN_PASSWORD ||
                    ""
                );

            if (
                !safeStringEqual(
                    password,
                    correctPassword
                )
            ) {

                return response
                    .status(401)
                    .json({

                        message:
                            "Incorrect password."
                    });
            }

            const token =
                createSessionToken();

            setAdminSessionCookie(
                response,
                token
            );

            return response
                .status(200)
                .json({

                    authenticated:
                        true
                });

        } catch (error) {

            return next(error);
        }
    }
);


/* =========================================================
   ADMIN LOGOUT
   ========================================================= */

app.post(
    "/api/admin/logout",
    (
        request,
        response
    ) => {

        clearAdminSessionCookie(
            response
        );

        return response
            .status(200)
            .json({

                authenticated:
                    false
            });
    }
);


/* =========================================================
   ADMIN SESSION CHECK
   ========================================================= */

app.get(
    "/api/admin/session",
    (
        request,
        response
    ) => {

        response.setHeader(
            "Cache-Control",
            "no-store"
        );

        return response
            .status(200)
            .json({

                authenticated:
                    requestIsAuthenticated(
                        request
                    )
            });
    }
);


/* =========================================================
   GET ALL INQUIRIES
   ========================================================= */

app.get(
    "/api/admin/inquiries",
    requireAdmin,
    async (
        request,
        response,
        next
    ) => {

        try {

            const db =
                await getPool();

            const [rows] =
                await db.execute(`
                    SELECT
                        id,
                        name,
                        phone,
                        message,
                        status,
                        created_at AS createdAt

                    FROM inquiries

                    ORDER BY
                        created_at DESC,
                        id DESC
                `);

            response.setHeader(
                "Cache-Control",
                "no-store"
            );

            return response
                .status(200)
                .json({

                    inquiries:
                        rows
                });

        } catch (error) {

            return next(error);
        }
    }
);


/* =========================================================
   UPDATE STATUS
   ========================================================= */

app.patch(
    "/api/admin/inquiries/:id/status",
    requireAdmin,
    async (
        request,
        response,
        next
    ) => {

        try {

            const db =
                await getPool();

            const id =
                parseInquiryId(
                    request.params.id
                );

            const status =
                cleanText(
                    request.body.status
                ).toLowerCase();

            const allowedStatuses = [
                "new",
                "contacted",
                "closed"
            ];

            if (!id) {

                return response
                    .status(400)
                    .json({

                        message:
                            "Invalid inquiry ID."
                    });
            }

            if (
                !allowedStatuses.includes(
                    status
                )
            ) {

                return response
                    .status(400)
                    .json({

                        message:
                            "Invalid inquiry status."
                    });
            }

            const [result] =
                await db.execute(
                    `
                        UPDATE inquiries

                        SET status = ?

                        WHERE id = ?
                    `,
                    [
                        status,
                        id
                    ]
                );

            if (
                result.affectedRows === 0
            ) {

                return response
                    .status(404)
                    .json({

                        message:
                            "Inquiry not found."
                    });
            }

            return response
                .status(200)
                .json({

                    message:
                        "Inquiry status updated.",

                    status:
                        status
                });

        } catch (error) {

            return next(error);
        }
    }
);


/* =========================================================
   DELETE INQUIRY
   ========================================================= */

app.delete(
    "/api/admin/inquiries/:id",
    requireAdmin,
    async (
        request,
        response,
        next
    ) => {

        try {

            const db =
                await getPool();

            const id =
                parseInquiryId(
                    request.params.id
                );

            if (!id) {

                return response
                    .status(400)
                    .json({

                        message:
                            "Invalid inquiry ID."
                    });
            }

            const [result] =
                await db.execute(
                    `
                        DELETE FROM inquiries

                        WHERE id = ?
                    `,
                    [
                        id
                    ]
                );

            if (
                result.affectedRows === 0
            ) {

                return response
                    .status(404)
                    .json({

                        message:
                            "Inquiry not found."
                    });
            }

            return response
                .status(200)
                .json({

                    message:
                        "Inquiry deleted."
                });

        } catch (error) {

            return next(error);
        }
    }
);


/* =========================================================
   HEALTH CHECK
   ========================================================= */

app.get(
    "/api/health",
    async (
        request,
        response,
        next
    ) => {

        try {

            const db =
                await getPool();

            await db.query(
                "SELECT 1"
            );

            return response
                .status(200)
                .json({

                    ok:
                        true,

                    database:
                        "connected"
                });

        } catch (error) {

            return next(error);
        }
    }
);


/* =========================================================
   PUBLIC FOLDER
   ========================================================= */

const publicPath =
    path.join(
        __dirname,
        "public"
    );

app.use(
    express.static(
        publicPath
    )
);


/* =========================================================
   404
   ========================================================= */

app.use(
    (
        request,
        response
    ) => {

        if (
            request.path.startsWith(
                "/api/"
            )
        ) {

            return response
                .status(404)
                .json({

                    message:
                        "API route not found."
                });
        }

        return response
            .status(404)
            .send(
                "Page not found."
            );
    }
);


/* =========================================================
   ERROR HANDLER
   ========================================================= */

app.use(
    (
        error,
        request,
        response,
        next
    ) => {

        console.error(error);

        if (
            response.headersSent
        ) {

            return next(error);
        }

        const statusCode =
            Number(
                error.statusCode
            ) >= 400

                ? Number(
                    error.statusCode
                )

                : 500;

        const message =

            IS_PRODUCTION &&
            statusCode >= 500

                ? "Server error. Please try again later."

                : (
                    error.message ||
                    "Server error."
                );

        return response
            .status(statusCode)
            .json({

                message:
                    message
            });
    }
);


/* =========================================================
   START SERVER
   ========================================================= */

if (
    require.main === module
) {

    app.listen(
        PORT,
        () => {

            console.log(
                `RhinoStrength server running at http://localhost:${PORT}`
            );
        }
    );
}


/* =========================================================
   VERCEL EXPORT
   ========================================================= */

module.exports = app;