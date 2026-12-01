const { Redis } = require('ioredis');
require("dotenv").config();

const redis = new Redis({
    port: process.env.REDIS_PORT,
    host: process.env.REDIS_HOST,
    password: process.env.REDIS_PASSWORD,
});

redis.on('connect', () => console.log("Connected to redis"));

module.exports = redis;