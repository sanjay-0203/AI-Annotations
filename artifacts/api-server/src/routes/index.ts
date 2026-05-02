import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import usersRouter from "./users";
import clientsRouter from "./clients";
import projectsRouter from "./projects";
import tasksRouter from "./tasks";
import annotationsRouter from "./annotations";
import workforceRouter from "./workforce";
import exportsRouter from "./exports";
import dashboardRouter from "./dashboard";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(usersRouter);
router.use(clientsRouter);
router.use(projectsRouter);
router.use(tasksRouter);
router.use(annotationsRouter);
router.use(workforceRouter);
router.use(exportsRouter);
router.use(dashboardRouter);

export default router;
