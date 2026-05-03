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
import storageRouter from "./storage";
import commentsRouter from "./comments";
import auditRouter from "./audit";
import webhooksRouter from "./webhooks";
import settingsRouter from "./settings";
import preAnnotationRouter from "./pre-annotation";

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
router.use(storageRouter);
router.use(commentsRouter);
router.use(auditRouter);
router.use(webhooksRouter);
router.use(settingsRouter);
router.use(preAnnotationRouter);

export default router;
