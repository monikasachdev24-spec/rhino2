"use strict";

const mysql = require("mysql2");


/* =========================================================
   MYSQL SETTINGS
========================================================= */

const DB_HOST = String(process.env.DB_HOST || "");
const DB_USER = String(process.env.DB_USER || "");
const DB_PASSWORD = String(process.env.DB_PASSWORD || "");
const DB_NAME = String(process.env.DB_NAME || "");

const DB_PORT =
    Number(process.env.DB_PORT) || 3306;

const DB_POOL_LIMIT =
    Number(process.env.DB_POOL_LIMIT) || 5;

const DB_SSL =
    String(process.env.DB_SSL || "false").toLowerCase() === "true";


/* =========================================================
   CHECK REQUIRED DATABASE VALUES
========================================================= */

if (!DB_HOST) {
    throw new Error("DB_HOST is missing.");
}

if (!DB_USER) {
    throw new Error("DB_USER is missing.");
}

if (!DB_NAME) {
    throw new Error("DB_NAME is missing.");
}


/* =========================================================
   CREATE MYSQL CONNECTION POOL
========================================================= */

const rawPool = mysql.createPool({

    host: DB_HOST,

    port: DB_PORT,

    user: DB_USER,

    password: DB_PASSWORD,

    database: DB_NAME,

    waitForConnections: true,

    connectionLimit: DB_POOL_LIMIT,

    queueLimit: 0,

    enableKeepAlive: true,

    keepAliveInitialDelay: 0,

    charset: "utf8mb4",

    ssl: DB_SSL
        ? {
            rejectUnauthorized: true
        }
        : undefined

});


const pool = rawPool.promise();


/* =========================================================
   VERCEL DATABASE POOL SUPPORT
========================================================= */

let vercelPoolReady = Promise.resolve();


if (process.env.VERCEL) {

    vercelPoolReady =
        import("@vercel/functions")
            .then(({ attachDatabasePool }) => {

                attachDatabasePool(rawPool);

            });

}


/* =========================================================
   INITIALIZE DATABASE TABLE
========================================================= */

let initializationPromise = null;


function initializeDatabase() {

    if (initializationPromise) {
        return initializationPromise;
    }


    initializationPromise = (

        async () => {

            await vercelPoolReady;


            await pool.execute(`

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

                    PRIMARY KEY (id),

                    INDEX idx_created_at (created_at),

                    INDEX idx_status (status)

                )
                ENGINE=InnoDB
                DEFAULT CHARSET=utf8mb4
                COLLATE=utf8mb4_unicode_ci

            `);


            console.log("MySQL database ready.");

        }

    )().catch((error) => {

        initializationPromise = null;

        throw error;

    });


    return initializationPromise;

}


/* =========================================================
   CREATE INQUIRY
========================================================= */

async function createInquiry({
    name,
    phone,
    message
}) {

    await initializeDatabase();


    const [result] =
        await pool.execute(
            `
                INSERT INTO inquiries (
                    name,
                    phone,
                    message,
                    status
                )

                VALUES (?, ?, ?, 'new')
            `,
            [
                name,
                phone,
                message
            ]
        );


    return Number(result.insertId);

}


/* =========================================================
   GET ALL INQUIRIES
========================================================= */

async function getAllInquiries() {

    await initializeDatabase();


    const [rows] =
        await pool.execute(`
            SELECT

                id,
                name,
                phone,
                message,
                status,

                created_at AS createdAt,

                updated_at AS updatedAt

            FROM inquiries

            ORDER BY
                created_at DESC,
                id DESC
        `);


    return rows;

}


/* =========================================================
   UPDATE INQUIRY STATUS
========================================================= */

async function updateInquiryStatus(
    id,
    status
) {

    await initializeDatabase();


    const [result] =
        await pool.execute(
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


    return result.affectedRows > 0;

}


/* =========================================================
   DELETE INQUIRY
========================================================= */

async function deleteInquiry(id) {

    await initializeDatabase();


    const [result] =
        await pool.execute(
            `
                DELETE FROM inquiries

                WHERE id = ?
            `,
            [
                id
            ]
        );


    return result.affectedRows > 0;

}


/* =========================================================
   TEST DATABASE CONNECTION
========================================================= */

async function testDatabaseConnection() {

    await initializeDatabase();

    await pool.execute("SELECT 1");

    return true;

}


/* =========================================================
   EXPORTS
========================================================= */

module.exports = {

    createInquiry,

    getAllInquiries,

    updateInquiryStatus,

    deleteInquiry,

    testDatabaseConnection

};