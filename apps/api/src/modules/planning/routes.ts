import { Router } from "express";
import { asyncHandler } from "../../lib/http";
import * as ctrl from "./controller";

export const planningRouter = Router();

// Day and range fetch
planningRouter.get("/core/planning/day", asyncHandler(ctrl.listDay));
planningRouter.get("/core/planning/range", asyncHandler(ctrl.listRange));
planningRouter.get("/core/planning/availability", asyncHandler(ctrl.availability));

// Blocks CRUD
planningRouter.post("/core/planning/blocks", asyncHandler(ctrl.createBlock));
planningRouter.put("/core/planning/blocks/:id", asyncHandler(ctrl.updateBlock));
planningRouter.delete("/core/planning/blocks/:id", asyncHandler(ctrl.deleteBlock));
