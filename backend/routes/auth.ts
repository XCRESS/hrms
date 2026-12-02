import { Router } from "express";
import { register, login } from "../controllers/user.controllers.js";
import { listSessions, revokeSession, revokeOtherSessions, logout } from "../controllers/session.controllers.js";
import authMiddleware from "../middlewares/auth.middleware.js";
import { validateBody, validateParams } from "../middlewares/zodValidation.middleware.js";
import { registerSchema, loginSchema, sessionIdParamsSchema } from "../validators/auth.schemas.js";
import { loginAccountLimiter, loginIpLimiter } from "../middlewares/rateLimit.middleware.js";

const router: Router = Router();
// Only an admin can register new users.
router.post("/register", authMiddleware(["admin", "hr"]), validateBody(registerSchema), register);
router.post("/login", loginIpLimiter, loginAccountLimiter, validateBody(loginSchema), login);
router.post("/logout", authMiddleware(), logout);

router.get("/sessions", authMiddleware(), listSessions);
router.post("/sessions/revoke-others", authMiddleware(), revokeOtherSessions);
router.delete("/sessions/:id", authMiddleware(), validateParams(sessionIdParamsSchema), revokeSession);

export default router;
