"""生成示例数据，方便第一次打开就能看到各模块效果。

用法（在 backend 目录下执行）：
    python scripts/seed_demo.py
覆盖模块：待办、备忘录、灵感、剪贴板、每日复盘、资源库、双向链接、统一标签、归档区。
已有数据时会跳过写入，不会重复插入。
"""
import os
import sys
from datetime import date, datetime, timedelta

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.database import SessionLocal, init_db  # noqa: E402
from app.models import (  # noqa: E402
    ClipboardItem,
    DailyReview,
    EntryLink,
    Idea,
    Memo,
    Resource,
    Task,
)
from app.tags_util import get_or_create_tags  # noqa: E402


def main() -> None:
    init_db()
    db = SessionLocal()
    try:
        if db.query(Task).count() > 0:
            print("已有数据，跳过示例数据写入。")
            return

        today = date.today()
        now = datetime.now()

        # ---------- 待办 ----------
        t_weekly = Task(
            title="整理本周工作周报",
            priority=2,
            due_date=today + timedelta(days=1),
            note="汇总项目进度、风险与下周计划；数据取自复盘区",
            tags=get_or_create_tags(db, ["工作", "实习"]),
        )
        t_interview = Task(
            title="准备家教面试的自我介绍",
            priority=2,
            due_date=today + timedelta(days=1),
            note="模板已放进资源库，直接改姓名和经历",
            tags=get_or_create_tags(db, ["家教", "面试"]),
        )
        t_water = Task(
            title="给家里换一桶饮用水",
            priority=0,
            due_date=today,
            tags=get_or_create_tags(db, ["生活"]),
        )
        t_book = Task(
            title="阅读《深度工作》第 3 章",
            priority=1,
            note="读到重点记进备忘录",
            tags=get_or_create_tags(db, ["学习", "四级"]),
        )
        t_done = Task(
            title="提交四级报名信息",
            priority=1,
            due_date=today - timedelta(days=2),
            done=True,
            completed_at=now - timedelta(days=1),
            archived_at=now - timedelta(days=1),
            note="已完成并归档，留作复盘",
            tags=get_or_create_tags(db, ["四级", "学习"]),
        )
        db.add_all([t_weekly, t_interview, t_water, t_book, t_done])
        db.flush()

        # ---------- 备忘录 ----------
        m_week = Memo(
            title="周会要点",
            content=(
                "1. 需求评审延后到下周三\n"
                "2. 服务器告警阈值需要下调\n"
                "3. 下个迭代聚焦移动端体验\n"
                "4. 周报模板见资源库"
            ),
            tags=get_or_create_tags(db, ["工作"]),
        )
        m_book = Memo(
            title="想买的几本书",
            content="- 《纳瓦尔宝典》\n- 《代码整洁之道》\n- 《思考，快与慢》",
            tags=get_or_create_tags(db, ["学习", "生活"]),
        )
        m_intern = Memo(
            title="实习投递进展",
            content="投了 3 家：A 公司已约面、B 公司等回复、C 公司拒。\n面试复盘写在每日复盘里。",
            tags=get_or_create_tags(db, ["实习", "面试"]),
        )
        db.add_all([m_week, m_book, m_intern])
        db.flush()

        # ---------- 灵感 ----------
        i_voice = Idea(
            content="做个语音速记入口，走路时也能记灵感",
            tags=get_or_create_tags(db, ["创业项目"]),
        )
        i_bread = Idea(
            content="周末试试用铸铁锅做一次欧包",
            tags=get_or_create_tags(db, ["生活"]),
        )
        i_resume = Idea(
            content="把常用简历片段做成可勾选组合的模板库",
            tags=get_or_create_tags(db, ["创业项目", "实习"]),
        )
        i_old = Idea(
            content="（旧灵感）做一个每日打卡小程序",
            tags=get_or_create_tags(db, ["创业项目"]),
            archived_at=now - timedelta(days=45),
        )
        db.add_all([i_voice, i_bread, i_resume, i_old])
        db.flush()

        # ---------- 快速剪贴板 ----------
        db.add_all(
            [
                ClipboardItem(
                    kind="url",
                    title="设计系统参考",
                    content="https://m3.material.io/components",
                    pinned=True,
                    tags=get_or_create_tags(db, ["工作"]),
                ),
                ClipboardItem(
                    kind="text",
                    title="一段常用文案",
                    content="你好，我是……，很高兴认识你。这条是从手机复制、电脑端粘贴用的临时片段。",
                    tags=get_or_create_tags(db, ["生活"]),
                ),
                ClipboardItem(
                    kind="url",
                    title="四级报名入口",
                    content="https://cet.neea.edu.cn/",
                    tags=get_or_create_tags(db, ["四级", "学习"]),
                ),
            ]
        )

        # ---------- 每日复盘 ----------
        if not db.query(DailyReview).filter(DailyReview.review_date == today).first():
            db.add(
                DailyReview(
                    review_date=today,
                    done_summary="完成四级报名、把周报框架搭好、整理了 3 条实习线索。",
                    blocked_summary="周报的数据口径还没和同事对齐，卡在等回复。",
                    new_thoughts="可以把复盘区的『卡住』自动变成待办，明天就试。",
                    mood=4,
                    tags=get_or_create_tags(db, ["复盘"]),
                )
            )

        # ---------- 资源库 ----------
        r_interview = Resource(
                    title="面试自我介绍模板（家教）",
                    category="家教",
                    content=(
                        "各位家长好，我是 XXX，XX 大学 XX 专业大二学生。\n"
                        "1. 学科基础：高数/英语成绩……\n"
                        "2. 家教经验：带过 X 名初二学生，平均提分……\n"
                        "3. 教学方法：先摸底—定计划—每次课留 10 分钟复盘。\n"
                        "4. 时间安排：周末全天可排课。"
                    ),
                    tags=get_or_create_tags(db, ["家教", "面试"]),
                )
        r_survey = Resource(
                    title="用户调研提纲模板",
                    category="调研",
                    content=(
                        "1. 背景与目标（一句话说清要验证什么假设）\n"
                        "2. 受访者画像与筛选条件\n"
                        "3. 现状问题：现在怎么做这件事？最烦的一步是什么？\n"
                        "4. 期望：如果有个工具帮你，最想它先解决哪一步？\n"
                        "5. 收尾：愿不愿意试用/推荐给同事？"
                    ),
                    tags=get_or_create_tags(db, ["创业项目", "工作"]),
                )
        r_weekly = Resource(
                    title="周报模板",
                    category="工作",
                    content="本周进展：\n- \n\n风险与卡点：\n- \n\n下周计划：\n- ",
                    tags=get_or_create_tags(db, ["工作"]),
                )
        db.add_all([r_interview, r_survey, r_weekly])
        db.flush()

        # ---------- 双向链接 ----------
        db.add_all(
            [
                EntryLink(
                    from_type="task",
                    from_id=t_weekly.id,
                    to_type="memo",
                    to_id=m_week.id,
                    note="周报内容取自周会要点",
                ),
                EntryLink(
                    from_type="task",
                    from_id=t_interview.id,
                    to_type="resource",
                    to_id=r_interview.id,
                    note="用资源库里的自我介绍模板",
                ),
                EntryLink(
                    from_type="memo",
                    from_id=m_intern.id,
                    to_type="idea",
                    to_id=i_resume.id,
                    note="投递进展催生了模板库的想法",
                ),
            ]
        )

        db.commit()
        print("示例数据写入完成：待办 5、备忘录 3、灵感 4、剪贴板 3、复盘 1、资源库 3、链接 3。")
    finally:
        db.close()


if __name__ == "__main__":
    main()
