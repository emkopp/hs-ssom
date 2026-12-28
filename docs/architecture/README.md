# System design

How the school site runs on AWS. It has no servers to manage: one web address serves both
the pages and the API, and course files go directly between the browser and private storage.

This shows dev, the environment that releases go to, as defined in code on 2026-12-27. If
the picture and [infra/](../../infra/) ever differ, the code is right.

[![System design diagram: the browser, AWS services, monitoring, and release steps, joined by numbered arrows](system-design.svg)](system-design.svg)

There is also an interactive version in
[cloud-reference-architecture](cloud-reference-architecture/). Download the folder and open
[index.html](cloud-reference-architecture/index.html) in a browser to trace connections and see
which cloud design patterns the site uses. Its toggle switches between the whole site and the
daily analytics copies (ETL and analytics). Each view is built from its own model file:
[whole site](cloud-reference-architecture/hs-ssom-system-design.model.json) and
[analytics](cloud-reference-architecture/hs-ssom-analytics.model.json).

The site itself shows these diagrams and steps, on its Architecture page under Support. It
reads this file and the model files when it is built, so a change here changes the site, and its
pull request gets no `[skip ci]`. Keep the form that the site reads: the date in the sentence
above, and under "Steps" the three groups, each a numbered list whose items start with a title in
bold. The tests fail if the form changes.

## Steps

The numbers match the blue markers in the diagram.

### Using the site

1. **Open the site.** The browser loads the React app from CloudFront, which reads it from a
   private S3 bucket. Only this CloudFront distribution may read that bucket.
2. **Sign in.** Cognito shows the sign-up, sign-in, and password reset pages, then gives the
   browser tokens that last 60 minutes.
3. **Or use Amazon.** People can choose Continue with Amazon. Cognito confirms the sign-in
   with Amazon. If someone already has an account at that address, the People function can
   connect the two.
4. **Record new people.** Cognito calls a Lambda function around sign-up. It writes the new
   person to the People table. They can use nothing until an administrator approves them.
5. **Call the API.** API calls use the same web address, under `/api/*`. CloudFront passes
   them to API Gateway and never caches them.
6. **Check the token.** API Gateway refuses any call without a valid token, and slows traffic
   above 20 requests a second. Each area of the site has its own function.
7. **Check the person.** The functions look up the caller in the People table to decide what
   they may do. The People, Admin, and class deletion
   functions also update it.
8. **Read and write data.** Notes and course content are kept in their own DynamoDB tables,
   billed per request. A function of its own deletes a retired class for good, with its files.
9. **Sign a file link.** For a course file or picture, the Courses function checks access, then makes a
   signed link that lasts 5 minutes. It also checks each upload before adding it to a course.
10. **Move the file.** The browser sends or fetches the file directly with S3, up to 10 MB.
    Files never pass through the API or CloudFront.

### Monitoring

11. **Watch the site.** Every 5 minutes a function tries the home page, the API, and the
    sign-in pages, and reports the result to CloudWatch.
12. **Email the owner.** All functions send logs and metrics to CloudWatch. When one of 10
    alarms fires, SNS emails the owner.

### Release

13. **Start a release.** A merge to `main` starts GitHub Actions. It signs in to AWS through
    IAM roles, so GitHub stores no AWS keys.
14. **Save the plan.** OpenTofu works out the changes and saves the plan to a private bucket.
    The release then waits for approval, by the owner or the `senior-engineer` agent.
15. **Apply and publish.** OpenTofu applies exactly that plan. The release then publishes the
    web files, clears the CloudFront cache, and tests the live site.

## Not drawn

- **Budget alert:** AWS Budgets emails the owner when the month's cost passes, or is forecast
  to pass, $5.
- **Tracing:** every function also sends traces to AWS X-Ray.
- **Analytics copies:** each day a scheduled function has DynamoDB export the People and
  Courses tables to a private bucket, which the owner queries with Athena
  ([spec 009](../../specs/009-daily-analytics-exports/spec.md)). The site never reads them.
  The interactive version's "ETL and analytics" view draws them.
- **Pull requests:** each one gets the checks and a read-only preview of infrastructure
  changes.
- **Approved emails table:** still defined in DynamoDB, but no function has access to it.
- **Production:** a second copy, defined with the same modules and without the analytics. It has its
  own release workflow, which only the owner starts, for a version that dev has tested, and which
  waits for the owner's approval ([guide](../production.md)). It has run since 2026-12-27. It also
  keeps history from which data can be restored, and its sign-up is closed.

The reasons behind the design are in the [decision records](../adr/).
