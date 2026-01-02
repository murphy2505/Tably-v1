import { Router } from "express";
import { asyncHandler } from "../../lib/http";
import * as ctrl from "./controller";

export const openingHoursRouter = Router();

openingHoursRouter.get("/core/opening-hours", asyncHandler(ctrl.getOpeningHours));
openingHoursRouter.put("/core/opening-hours", asyncHandler(ctrl.putOpeningHours));
openingHoursRouter.get("/core/opening-hours/rules", asyncHandler(ctrl.getRules));
openingHoursRouter.put("/core/opening-hours/rules", asyncHandler(ctrl.putRules));

openingHoursRouter.get("/core/opening-hours/exceptions", asyncHandler(ctrl.listExceptions));
openingHoursRouter.post("/core/opening-hours/exceptions", asyncHandler(ctrl.createException));
openingHoursRouter.put("/core/opening-hours/exceptions/:id", asyncHandler(ctrl.updateException));
openingHoursRouter.delete("/core/opening-hours/exceptions/:id", asyncHandler(ctrl.deleteException));
