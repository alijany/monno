import json
import os
from pathlib import Path
import subprocess
import sys
import shutil
import uuid
import tempfile
import time

repo = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[2]
pipeline = (repo / '.drone.yml').read_text()


def extract(name):
    section = pipeline.split('  - name: ' + name + '\n', 1)[1]
    lines = section.split('    commands:\n      - |\n', 1)[1].splitlines()
    body = []
    for line in lines:
        if line and not line.startswith('        '):
            break
        body.append(line[8:] if line else '')
    return '\n'.join(body).replace('$${', '${') + '\n'


def run(args, cwd, env=None, check=True):
    result = subprocess.run(args, cwd=cwd, env=env, capture_output=True, text=True)
    if check and result.returncode:
        raise RuntimeError('Command failed: ' + repr(args) + '\n' + result.stdout[-2500:] + result.stderr[-2500:])
    return result


base = extract('build base')
deploy = extract('build and deploy')
token = uuid.uuid4().hex[:10]
root = Path(tempfile.mkdtemp(prefix='drone-recovery-'))
print('Fixture directory:', root, flush=True)
fixture = '''name: ${PROJECT_NAME}
services:
  db:
    image: alpine:latest
    command: ['sleep', '3600']
    healthcheck:
      test: ['CMD', 'true']
      interval: 1s
      retries: 1
  api:
    container_name: ${PROJECT_NAME}-api
    image: ${PROJECT_NAME}-api:${DEPLOY_IMAGE_TAG:-legacy}
    build:
      context: .
      args:
        TEST_RELEASE: ${TEST_RELEASE:-old}
    command: ['sleep', '3600']
    depends_on:
      db:
        condition: service_healthy
    healthcheck:
      test: ['CMD', 'test', '-f', '/ready']
      interval: 1s
      retries: 1
  pwa:
    container_name: ${PROJECT_NAME}-pwa
    image: ${PROJECT_NAME}-pwa:${DEPLOY_IMAGE_TAG:-legacy}
    build:
      context: .
      args:
        TEST_RELEASE: ${TEST_RELEASE:-old}
    command: ['sleep', '3600']
    healthcheck:
      test: ['CMD', 'test', '-f', '/ready']
      interval: 1s
      retries: 1
'''
dockerfile = '''FROM alpine:latest
ARG TEST_RELEASE=old
RUN test "$TEST_RELEASE" != build-fail && echo "$TEST_RELEASE" > /release && if [ "$TEST_RELEASE" != unhealthy ]; then touch /ready; fi
'''


def ids(project):
    result = {}
    for service in ['api', 'pwa']:
        r = subprocess.run(['docker','inspect',project+'-'+service], capture_output=True, text=True)
        if not r.returncode:
            c = json.loads(r.stdout)[0]
            result[service] = (c['Id'], c['Image'], c['State']['Health']['Status'])
    return result


def scenario(label, release, baseline='complete', fail_rollback=False):
    project = 'dronecheck' + token + label.replace('-', '')
    path = root / label
    path.mkdir()
    envdir = path / 'production-env'
    envdir.mkdir()
    (path / 'docker-compose.yml').write_text(fixture)
    (path / 'Dockerfile').write_text(dockerfile)
    (path / '.env').write_text('PROJECT_NAME='+project+'\n')
    compose = ['docker','compose','-p',project,'-f','docker-compose.yml']
    try:
        if baseline != 'none':
            services = ['api','pwa'] if baseline == 'complete' else ['api']
            run(compose+['up','-d','--build','--wait','--wait-timeout','15',*services], path)
        before = ids(project)
        db_before = run(['docker','inspect','--format','{{.Id}}',project+'-db-1'],path,check=False).stdout.strip()
        (envdir / '.env').write_text('PROJECT_NAME='+project+'\nTEST_RELEASE='+release+'\nSENTINEL=secret-must-not-appear\n')
        script = deploy.replace('/environments', str(envdir)).replace('--wait-timeout 300','--wait-timeout 15')
        if fail_rollback:
            fakebin = path / 'bin'
            fakebin.mkdir()
            # Inject only a failed rollback command, exercising the real failure handler.
            (fakebin / 'docker').write_text('#!/bin/sh\ncase " $* " in *" -f .drone-rollback.yml up "*) exit 42;; esac\nexec /usr/bin/docker "$@"\n')
            (fakebin / 'docker').chmod(0o755)
        (path / 'deploy.sh').write_text(script)
        env = dict(os.environ, DRONE_COMMIT_SHA='a'*40, DRONE_BUILD_NUMBER='123', PATH=str(path/'bin')+':'+os.environ['PATH'])
        result = run(['sh','-x','deploy.sh'],path,env=env,check=False)
        after = ids(project)
        db_after = run(['docker','inspect','--format','{{.Id}}',project+'-db-1'],path,check=False).stdout.strip()
        if db_before:
            assert db_before == db_after, 'Database container changed during application deployment/recovery'
        log = result.stdout + result.stderr
        assert 'secret-must-not-appear' not in log, 'Environment secret leaked'
        outcome = (path / '.drone-deploy-result.txt').read_text() if (path / '.drone-deploy-result.txt').exists() else ''
        if baseline == 'partial' or release == 'build-fail':
            assert result.returncode != 0
            assert before == after, 'Containers changed before rollout'
        elif release == 'healthy':
            assert result.returncode == 0, log
            assert all(c[2]=='healthy' for c in after.values())
            assert all(after[s][1] != before[s][1] for s in before)
            assert 'Deployment healthy:' in outcome
        elif baseline == 'none':
            assert result.returncode != 0
            assert 'No previous complete' in outcome
        elif fail_rollback:
            assert result.returncode != 0
            assert 'rollback also failed' in outcome
        else:
            assert result.returncode != 0, 'Recovered deployment incorrectly passed'
            assert 'restored and passed health checks' in outcome, log
            assert all(after[s][1]==before[s][1] and after[s][2]=='healthy' for s in before), log
        print('PASS',label,'exit='+str(result.returncode),outcome.strip(),flush=True)
        (path / 'output.log').write_text(log)
    finally:
        run(compose+['down','--remove-orphans'],path,check=False)
        refs = subprocess.check_output(['docker','image','ls','--format','{{.Repository}}:{{.Tag}}'],text=True).splitlines()
        for ref in refs:
            if ref.startswith(project+'-'):
                subprocess.run(['docker','image','rm',ref],capture_output=True)


for label, release, baseline, fail in [
    ('healthy','healthy','complete',False),
    ('build-fails','build-fail','complete',False),
    ('recovers','unhealthy','complete',False),
    ('rollback-fails','unhealthy','complete',True),
    ('first-fails','unhealthy','none',False),
    ('partial','healthy','partial',False),
]:
    scenario(label,release,baseline,fail)

# Verify the reported base-tag regression without rebuilding the real app here.
for name in ['valid','missing','invalid']:
    path=root/('base-'+name); path.mkdir()
    envdir=path/'production-env'; envdir.mkdir()
    project='valid_project' if name=='valid' else ('Invalid!' if name=='invalid' else '')
    (envdir/'.env').write_text('PROJECT_NAME='+project+'\nSENTINEL=secret-must-not-appear\n')
    fakebin=path/'bin'; fakebin.mkdir()
    (fakebin/'docker').write_text('#!/bin/sh\nprintf "%s\\n" "$*" >> docker-arguments.txt\n')
    (fakebin/'docker').chmod(0o755)
    (path/'base.sh').write_text(base.replace('/environments',str(envdir)))
    env=dict(os.environ,PATH=str(fakebin)+':'+os.environ['PATH'])
    result=run(['sh','-x','base.sh'],path,env=env,check=False)
    assert 'secret-must-not-appear' not in result.stdout+result.stderr
    if name=='valid':
        assert result.returncode==0
        assert '-t valid_project-base:dependencies' in (path/'docker-arguments.txt').read_text()
    else:
        assert result.returncode!=0
        assert not (path/'docker-arguments.txt').exists()
    print('PASS base',name,flush=True)

shutil.rmtree(root)
print('All deployment scenarios passed.',flush=True)
