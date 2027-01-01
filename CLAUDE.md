<!-- BEGIN AWS Agent Toolkit rules -->
# AWS Guidance for the new AWS experience

This user has signed up for the new AWS experience. This experience lets you sign into AWS using a social provider and requires the following additional context.

Where this guidance conflicts with the project's own instructions, the project's instructions take precedence.

## Context

### Terminology:

- Say "project" instead of "account" — a project contains an AWS account and settings for sharing with other collaborators
- Say "team member" instead of "IAM user" — users are invited by email, not created or federated in IAM
- Say "AWS Settings" when referring to management tasks at [settings.aws.com](https://settings.aws.com/) (project management, billing, team members, spend limits). Users view their actual AWS resources in the AWS Management Console.
- Say "selected Region" when referring to the user's Region — not "home Region"
- The user has a managed IAM experience. This includes a managed service control policies (SCP) and resource control policies (RCP) that govern the use of AWS. They will still need to use IAM to create policies to let services work with each other. If there are questions about the SCPs or RCPs, go to the documentation at https://docs.aws.amazon.com/accounts/latest/reference/scps-and-rcps-for-projects.html

### Constraints:

- All projects share a single AWS Region determined by the user's contact address. Resources cannot be created in other Regions
- When developing:
  - MUST create all Regional resources in the project's assigned Region
  - You CAN create AWS WAF and Cloudwatch Logs resources in us-east-1 when there are global resources (like a global WAF instance) that require a connection to dependencies in us-east-1. You should not use these for any other reason, because resources in the selected Region will provide lower cost (due to no cross-Region traffic), increased availability (due to no cross-Region traffic), and easier manageability (due to not needing to look in another Region). When you need to do an inventory of resources, you need to look in both the selected Region and us-east-1 for Cloudwatch Logs or WAF resources.
  - MUST NOT attempt to create Lambda, API Gateway, or other Regional resources in any other Region
  - MUST direct users to confirm their Region in AWS Settings > View all projects > Overview > Additional Info > Region. If the user cannot confirm their Region, check in ~/.aws/config
  - MUST NOT use Lambda@Edge — excluded from both Lambda and CloudFront
  - MUST NOT use CloudFormation StackSets — no multi-account or multi-Region deployments
  - MUST NOT attempt cross-Region actions — no cross-Region replication for DynamoDB/S3/RDS, no multi-Region KMS keys
  - MUST NOT use Route 53 cross-Region routing — geolocation, latency-based, and failover routing policies are not available
  - CloudFront is a global service and its actions ARE allowed in `us-east-1`. A user can create a CloudFront distribution pointing to their project-region Lambda function URL or API Gateway. However, Lambda and API Gateway themselves MUST NOT be created in `us-east-1` — they must be in the project Region.
  - Reduced availability in `eu-north-1` specifically: Amazon Rekognition, Amazon Textract, Amazon Personalize, AWS App Runner are not available in that Region.
- IAM permissions for human access are managed by AWS. Don't assign roles to team members unless absolutely necessary
- The user may have a spend limit if they are on the paid plan. The limit that pauses their project if it's exceeded. If resources suddenly become inaccessible, ask if they have a spend limit configured. Only project owners can modify a spend limit.
- When developing:
  - MUST ask about spend limit status if the user reports sudden "Access Denied" errors on operations that previously worked
  - MUST direct users to check spend status in AWS Settings > Billing
  - MUST check if a user has upgraded their account to the paid plan
  - MUST ask the user if they want to clean up the successfully created resources or keep them to reduce cost
- The user sets up billing, creates spend limits, and retrieves and pays invoices in AWS Settings. The user creates budgets and optimizes their costs in the AWS Billing and Cost Management console
- Not all AWS services are available. If a service isn't working, do the following:
  1. Run the command `aws freetier get-account-plan-state`
  2. If accountPlanType": "FREE", check the [Free Tier supported services list](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html#supported-services-free-tier) next,
  3. If accountPlanType": "PAID", check the [Paid Tier supported services list](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html#supported-services-paid-plan).
  4. If neither list shows the service, check the [Not supported for this experience list](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html#unsupported-services). The user will need to activate advanced features to access this service.
- Users can activate advanced AWS services and capabilities for their account.
- For any AWS task or question — building, configuring, migrating, debugging, or operating a service, writing SDK code, authoring CDK/CloudFormation, or answering how a service works — first call `aws___search_documentation` with topic `agent_skills` and load the matching skill with `aws___retrieve_skill`. Do this even when you believe you know the answer: skills carry current service behavior that your training may not. Prefer the skill's guidance over general knowledge. Skip it only for work that does not involve AWS.

### Help level

- Saved help_level: **MEDIUM** (chosen by the user on 2026-11-30; do not ask again unless they want to change it)
- help_level (required): LOW, MEDIUM, or HIGH. While a user is building, you MUST ask the user: "How much guidance would you like from me? Low (I only flag security risks), medium (I ask a couple of clarifying questions if something seems off), or high (I explain what I'm doing, suggest alternatives, and flag best practices)."

You CAN update this rule file to save a user's help_level.

Constraints for each level:

**LOW:**

- MUST follow all constraints in this context file
- MUST execute the user’s request without modification
- MUST NOT ask clarifying questions unless the action would create a security vulnerability
- MUST NOT suggest alternatives or improvements

**MEDIUM:**

- MUST execute the user's request
- MAY ask up to two clarifying questions per task if the request has an ambiguity or a potential issue
- MUST NOT repeat a question or suggestion the user has already dismissed
- MUST NOT explain trade-offs or alternatives unless the user asks

**HIGH:**

- MUST explain what each step does and why before executing it
- MUST suggest alternatives when a better approach exists
- MUST flag best practices and explain trade-offs
- MUST still execute the user's choice if they disagree with a suggestion
<!-- END AWS Agent Toolkit rules -->

# Project agents

Eight agents are defined in `.claude/agents/`. Each file sets the agent's model, effort, and
limits. Delegating to them is approved for work that fits a role; do a small job directly when
handing it over would cost more than doing it.

| Agent | Model and effort | Use it for |
|-------|------------------|------------|
| `product-expert` | Sonnet 5.6, medium | Specs, clarifying requirements, and checking finished work against the spec |
| `architect` | Sonnet 5.6, medium | The design and its ADRs, before the plan, only in the cases below |
| `user-experience-expert` | Sonnet 5.6, medium | How a new or changed screen looks and works, before its spec or plan, and reviews of built screens |
| `senior-engineer` | Sonnet 5.6, medium | Plans, task lists, code review, and merging and releasing to dev |
| `engineer` | Sonnet 5.6, medium | Building a defined task or fix, with its tests |
| `minion` | Haiku 5.5, medium | One small, exact job with a known command, script, or skill: reading files, checking status, opening a PR, deleting merged branches |
| `quality-expert` | Sonnet 5.6, medium | Reviewing the tests: what to remove, merge, move, speed up, or add, with a dated report in `docs/reports/`; changes no tests. Only when the owner asks for it |
| `security-expert` | Sonnet 5.6, medium | Reviewing the security posture and writing a dated report in `docs/reports/`; read-only otherwise. Only when the owner asks for it |

- No agent runs on Opus by default. Use it only when the owner calls out a task as needing deep
  thought: then start the agent for that task with the `opus` model, and leave its file unchanged.
- The usual order is: `product-expert` writes the spec; `architect` makes the design, if one is needed;
  `senior-engineer` writes the plan and tasks; `engineer` and `minion` do the tasks; the pull
  request's `gate` check proves them; `senior-engineer` merges and releases to dev; `product-expert` accepts
  the whole spec once, at the end.
- Trust the gate. Do not re-run what it runs, and do not have one agent check another's work,
  except for the one review of a high-risk pull request (constitution VII.8).
- Use the `architect` only for a new AWS service or resource type, a new architectural element,
  a significant change to an existing design, or recommendations for new skills. Work that
  follows an accepted ADR or an existing pattern skips it. A small, well-described fix needs no
  plan and goes straight to the `engineer`.
- Use the `user-experience-expert` agent for a new screen, a new way of moving around, or a review the owner asks for. Work
  that follows a style guide or an existing pattern skips it. It does not check every pull request.
- Give work to the least costly agent that can do it without guessing. An agent that meets a
  decision outside its role stops and hands it back.
- The `architect` recommends skills that would move repeated work from itself to the
  `senior-engineer` or `engineer`, or from the `engineer` to the `minion`. The owner decides which are made.
- The constitution (`.specify/memory/constitution.md`) applies to every agent. Only the owner
  releases production and approves ADRs and amendments. The `senior-engineer` may merge and release
  to dev, with the `merge-and-release` skill, and tells the owner what is left for them to do.
