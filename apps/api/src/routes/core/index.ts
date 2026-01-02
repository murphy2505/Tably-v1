import { Router } from "express";
import sumupTerminalRouter from "./payments/sumupTerminalRoutes";
import sumupReadersRouter from "./payments/sumupReadersRoutes";

const coreRouter = Router();

// Canonical SumUp Terminal Payments
coreRouter.use("/payments/sumup/terminal", sumupTerminalRouter);
// Canonical SumUp readers listing
coreRouter.use("/payments/sumup/readers", sumupReadersRouter);

export default coreRouter;
